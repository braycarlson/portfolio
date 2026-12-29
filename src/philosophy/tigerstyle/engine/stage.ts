import { assert } from '@/assert';
import {
    cross,
    dot,
    is_vector,
    normalize,
    scale,
    subtract,
    VECTOR_UP,
    VECTOR_ZERO,
} from '@/philosophy/engine/vector';
import { create_air } from './air';
import { read_planes } from './bounds';
import { Ribbon, type Source, type Stir } from './ribbon';
import { read_puffs, SOURCE_NONE } from './smoke';
import { create_view, read_rays, type View } from './view';
import type { Cast } from './cast';
import type { Gpu, Target, TargetDeep, TargetSize, Texture, Uniforms } from './gpu';
import type { Programs } from './programs';
import type { Flame, Glow, Look, Picture } from './scene';

const BLACK = Object.freeze([0, 0, 0, 1] as const);
const FLAME_NONE: Flame = Object.freeze({ place: VECTOR_ZERO, power: 0 });
const FLOW = Object.freeze({ depth: 64, height: 64, width: 64 });
const FOG = Object.freeze({ depth: 64, height: 384, width: 192 });
const GLOWS_MAX = 8;
const GOBO_SIZE = 256;
const GRAIN_LAYER = 0.37;
const GRAIN_SIZE = 512;
const HAZE_PIXELS = 384 * 216;
const HAZE_SHARE = 1 / 3;
const MIST = Object.freeze({ depth: 96, height: 96, width: 96 });
const SAMPLES = 4;
const SAMPLES_UNDER_HANDHELD = 2;
const SHADE_SIZE = 768;
const SHRINK = 0.045;
const SMOKE_PIXELS = 3840 * 2160;
const SMOKE_SCALE = 2;
const SMOKE_SPARSE_HANDHELD = 2;

const PUFF = Object.freeze({ body: 0.044, dense: 1.5, ring: 0.07 });
const THREAD = Object.freeze({ body: 0.0125, dense: 9, ring: 0.034 });

export const FAR_PIXEL = 0.045;

interface Player {
    readonly cast: Cast;
    readonly far: boolean;
}

interface Props {
    readonly gobo: Texture;
    readonly shade: Texture;
    readonly smokes: readonly Ribbon[];
}

interface Set {
    readonly gobo: Uniforms;
    readonly lamp_view: View;
    readonly lit: Uniforms;
    readonly mirrored: readonly Player[];
    readonly mirrors: boolean;
    readonly picture: Picture;
    readonly players: readonly Player[];
    readonly shaded: readonly Player[];
    readonly smokes: readonly Ribbon[];
    readonly view: View;
}

interface Shade {
    readonly buffer: WebGLFramebuffer;
    readonly image: Texture;
}

interface Targets {
    readonly calm: Target;
    readonly deep: TargetDeep;
    readonly glow: Target;
    readonly haze: Target;
    readonly light: Target;
    readonly picture: Target;
    readonly smoke: Target;
    readonly soft: Target;
    readonly under: Target;
    readonly under_deep: TargetDeep;
}

function create_set(
    picture: Picture,
    { gobo, shade, smokes }: Props,
    { height, width }: TargetSize,
): Set {
    assert(picture.casts.length > 0, 'the list of casts is empty');
    assert(shade.handle !== null, 'the handle of the shadow texture is null');
    assert(gobo.handle !== null, 'the handle of the gobo texture is null');
    assert(smokes.length > 0, 'the list of smoke ribbons is empty');
    assert(Math.min(height, width) > 0, 'the picture size is not positive');

    const { blades, cone, fan, fill, lamp, lamp_goal, shade_angle, shade_goal } = picture.look;
    const lamp_shot = { angle: shade_angle, eye: lamp, goal: shade_goal, shift: [0, 0] as const };
    const lamp_view = create_view(lamp_shot, 1);
    const way = normalize(subtract(lamp_goal, lamp));
    const side = normalize(cross(way, VECTOR_UP));
    const rim = Math.sqrt(1 / cone[0] ** 2 - 1);
    const view = create_view(picture.shot, width / height);
    const floored = is_floor_seen(view, picture.look);
    const mirrored = floored ? find_players(picture.casts, view, -1, 0) : [];
    const inked = picture.inks.some(({ painted }) => painted.length > 0);

    return {
        gobo: { u_blades: blades, u_cone: cone, u_fan: picture.time * fan, u_rim: rim },
        lamp_view,
        lit: {
            u_cone: cone,
            u_fill: fill,
            u_gobo: gobo,
            u_lamp: lamp,
            u_lamp_turn: [...side, ...cross(side, way), ...way],
            u_lamp_view: lamp_view.matrix,
            u_rim: rim,
            u_shade: shade,
            u_time: picture.time,
        },
        mirrored,
        mirrors: floored && (inked || mirrored.length > 0),
        picture,
        players: find_players(picture.casts, view, 1, height),
        shaded: find_players(picture.casts, lamp_view, 1, 0),
        smokes: smokes.filter(({ alive }) => alive),
        view,
    };
}

function find_players(
    casts: readonly Cast[],
    view: View,
    flip: number,
    rows: number,
): readonly Player[] {
    assert(casts.length > 0, 'the list of casts is empty');
    assert(Math.abs(flip) === 1, 'the flip factor is not 1 or -1');
    assert(rows >= 0, 'the number of pixel rows is negative');
    assert(view.lens[1] > 0, 'the view height is not positive');

    const planes = read_planes(view, flip);

    return casts.flatMap((cast) => {
        const depth = cast.find_depth(planes);

        if (depth === null) return [];

        return [{ cast, far: depth * view.lens[1] * 2 >= rows * FAR_PIXEL }];
    });
}

function is_floor_seen(view: View, look: Look): boolean {
    assert(look.floor >= 0, 'the strength of the floor reflection is negative');
    assert(view.lens[1] > 0, 'the view height is not positive');

    const { ahead, lens, up } = view;

    return look.floor > 0 && ahead[1] < up[1] * (1 + lens[3]) * lens[1];
}

function read_glow({ halo, place, size }: Glow, view: View): readonly number[] {
    assert(is_vector(place), 'the position of the glow is not a valid vector');
    assert(size > 0, 'the size of the glow is not positive');
    assert(halo >= 0, 'the strength of the halo is negative');
    assert(view.lens[1] > 0, 'the view height is not positive');

    const { ahead, eye, lens, right, up } = view;
    const path = subtract(place, eye);
    const far = dot(path, ahead);
    const across = dot(path, right) / far / lens[0] + lens[2];
    const above = dot(path, up) / far / lens[1] + lens[3];

    return [across * 0.5 + 0.5, above * 0.5 + 0.5, size / (far * lens[1] * 2), halo];
}

export class Stage {
    private readonly fog: Texture;
    private readonly gobo: Target;
    private readonly gpu: Gpu;
    private readonly grain: Texture;
    private readonly programs: Programs;
    private readonly samples_under: number;
    private readonly shade: Shade;
    private readonly smokes: readonly Ribbon[];
    private fade = 0;
    private sources: readonly Source[] = [];
    private targets: Targets | null = null;

    constructor(gpu: Gpu, programs: Programs, handheld = false) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(programs.paint.slots.length > 0, 'the paint program has no uniforms');
        assert(typeof handheld === 'boolean', 'the handheld flag is not a boolean');

        const { gl } = gpu;
        const drawn = { format: gl.RGBA16F, kind: gl.TEXTURE_3D };
        const packed = { format: gl.RGB10_A2, kind: gl.TEXTURE_3D };
        const sliced = { format: gl.R8, kind: gl.TEXTURE_2D_ARRAY };
        const flow = create_air(gpu, programs.flow, { ...FLOW, ...packed });
        const noise = create_air(gpu, programs.mist, { ...MIST, ...drawn });
        const sparse = handheld ? SMOKE_SPARSE_HANDHELD : 1;
        this.gpu = gpu;
        this.programs = programs;
        this.samples_under = handheld ? SAMPLES_UNDER_HANDHELD : SAMPLES;
        this.fog = create_air(gpu, programs.fog, { ...FOG, ...sliced }, { u_noise: noise });
        this.gobo = gpu.create_target({ height: GOBO_SIZE, width: GOBO_SIZE }, 1, gl.R8);
        gl.deleteTexture(noise.handle);

        this.smokes = [THREAD, PUFF].map((look) => (
            new Ribbon(gpu, programs.drift, flow, look, sparse)
        ));
        this.grain = this.create_grain();
        this.shade = this.create_shade();
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    public advance({ passed, smokes, time }: Picture, stir: Stir): void {
        assert(passed >= 0, 'the elapsed time is negative');
        assert(smokes.length <= this.smokes.length, 'the picture has too many smoke sources');
        assert(Number.isFinite(time), 'the time is not finite');
        assert(stir.strength >= 0, 'the strength of the stir is negative');

        if (passed === 0) return;

        for (const [index, ribbon] of this.smokes.entries()) {
            const last = this.sources[index] ?? SOURCE_NONE;
            const next = smokes[index] ?? SOURCE_NONE;

            ribbon.advance(read_puffs(last, next, passed, time), stir);
        }

        this.sources = smokes.map((source) => source ?? SOURCE_NONE);
    }

    public clear(): void {
        this.sources = [];

        for (const ribbon of this.smokes) ribbon.clear();
    }

    public draw(picture: Picture, fade: number): void {
        assert(picture.casts.length > 0, 'the list of casts is empty');
        assert(fade >= 0, 'the fade is negative');

        const targets = this.read_targets();
        const props = { gobo: this.gobo.image, shade: this.shade.image, smokes: this.smokes };
        const set = create_set(picture, props, targets.picture);
        this.fade = fade;

        for (const cast of picture.casts) {
            const seen = [set.mirrored, set.players, set.shaded].some((players) => (
                players.some((player) => player.cast === cast)
            ));

            if (seen) cast.send();
        }

        for (const ink of picture.inks) ink.send();

        this.draw_shade(set);
        this.draw_gobo(set);
        this.draw_picture(set, targets);

        if (set.mirrors) this.draw_under(set, targets);
        if (set.smokes.length > 0) this.draw_smoke(set, targets);

        this.draw_haze(set, targets);
        this.draw_light(set, targets);
        this.draw_grade(set, targets);
    }

    public finish(): void {
        const { gl } = this.gpu;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }

    private create_grain(): Texture {
        const { gl } = this.gpu;
        const size = { height: GRAIN_SIZE, width: GRAIN_SIZE };
        const target = this.gpu.create_target(size, 8, gl.RGB10_A2);
        this.gpu.draw_into(target);
        this.gpu.use(this.programs.mist, { u_layer: GRAIN_LAYER });
        this.gpu.draw_pane();
        this.gpu.fill_levels(target.image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

        return target.image;
    }

    private create_shade(): Shade {
        const { gl } = this.gpu;
        const handle = gl.createTexture();
        this.gpu.bind_spare(gl.TEXTURE_2D, handle);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT32F, SHADE_SIZE, SHADE_SIZE);

        const buffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.DEPTH_ATTACHMENT,
            gl.TEXTURE_2D,
            handle,
            0,
        );
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);

        const reader = this.gpu.create_reader(true);

        return { buffer, image: { handle, kind: gl.TEXTURE_2D, reader } };
    }

    private create_targets({ height, width }: TargetSize): Targets {
        assert(Math.min(height, width) > 0, 'the target size is not positive');

        const half = { height: Math.ceil(height / 2), width: Math.ceil(width / 2) };
        const share = Math.min(HAZE_SHARE, Math.sqrt(HAZE_PIXELS / (width * height)));
        const small = { height: Math.ceil(height / 4), width: Math.ceil(width / 4) };
        const low = { height: Math.ceil(height * share), width: Math.ceil(width * share) };
        const dense = Math.min(SMOKE_SCALE, Math.sqrt(SMOKE_PIXELS / (width * height)));
        const fine = { height: Math.ceil(height * dense), width: Math.ceil(width * dense) };

        return {
            calm: this.gpu.create_target(low, 1, this.gpu.gl.RG16F),
            deep: this.gpu.create_target_deep({ height, width }, SAMPLES),
            glow: this.gpu.create_target(small),
            haze: this.gpu.create_target(low, 1, this.gpu.gl.RG16F),
            light: this.gpu.create_target({ height, width }),
            picture: this.gpu.create_target({ height, width }),
            smoke: this.gpu.create_target_solid(fine, this.gpu.gl.RG16F),
            soft: this.gpu.create_target(small, 7),
            under: this.gpu.create_target(half, 7),
            under_deep: this.gpu.create_target_deep(half, this.samples_under),
        };
    }

    private draw_bodies(set: Set, target: Target | TargetDeep, flip: number): void {
        assert(set.view.lens[1] > 0, 'the view height is not positive');
        assert(target.width > 0, 'the target width is not positive');
        assert(Math.abs(flip) === 1, 'the flip factor is not 1 or -1');

        const { gl } = this.gpu;
        const players = flip > 0 ? set.players : set.mirrored;
        const skins = { u_flip: flip, u_light: BLACK, u_shrink: SHRINK, u_view: set.view.matrix };
        this.gpu.draw_into(target);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.colorMask(false, false, false, false);

        for (const { cast, far } of players) cast.draw_body(this.programs.body, skins, far);

        gl.colorMask(true, true, true, true);
        gl.depthMask(false);
    }

    private draw_gobo({ gobo }: Set): void {
        assert('u_fan' in gobo, 'the uniform u_fan is missing');

        const { gl } = this.gpu;
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        this.gpu.draw_over(this.gobo);
        this.gpu.use(this.programs.gobo, gobo);
        this.gpu.draw_pane();
    }

    private draw_grade({ picture }: Set, { glow, light, soft }: Targets): void {
        assert(picture.look.glow >= 0, 'the strength of the glow is negative');
        assert(light.width > 0, 'the width of the light target is not positive');
        assert(soft.width === glow.width, 'the widths of the soft and glow targets differ');

        this.gpu.draw_over(soft);
        this.gpu.use(this.programs.shrink, { u_picture: light.image });
        this.gpu.draw_pane();
        this.gpu.fill_levels(soft.image);
        this.gpu.draw_over(glow);
        this.gpu.use(this.programs.glow, { u_soft: soft.image });
        this.gpu.draw_pane();
        this.gpu.draw_into(null);
        this.gpu.use(this.programs.grade, {
            u_fade: this.fade,
            u_glow: picture.look.glow,
            u_picture: light.image,
            u_soft: glow.image,
            u_time: picture.time,
        });
        this.gpu.draw_pane();
    }

    private draw_haze({ lit, picture, view }: Set, { calm, haze }: Targets): void {
        assert('u_lamp' in lit, 'the uniform u_lamp is missing');
        assert(picture.look.floor >= 0, 'the strength of the floor reflection is negative');
        assert(view.lens[1] > 0, 'the view height is not positive');
        assert(calm.width === haze.width, 'the widths of the calm and haze targets differ');

        const { gl } = this.gpu;
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        this.gpu.draw_over(haze);
        this.gpu.use(this.programs.haze, {
            ...lit,
            ...read_rays(view),
            u_floor: picture.look.floor,
            u_floor_edge: picture.look.floor_edge,
            u_fog: this.fog,
            u_layers: FOG.depth,
            u_least: picture.look.mist_least,
            u_level: Math.log2(HAZE_PIXELS / haze.width / haze.height) / 2,
            u_split: picture.look.split,
        });
        this.gpu.draw_pane();
        this.gpu.draw_over(calm);
        this.gpu.use(this.programs.calm, { u_picture: haze.image });
        this.gpu.draw_pane();
    }

    private draw_light(set: Set, targets: Targets): void {
        assert(set.picture.glows.length <= GLOWS_MAX, 'the picture has too many glows');
        assert(set.view.lens[1] > 0, 'the view height is not positive');
        assert(targets.light.width > 0, 'the width of the light target is not positive');

        const { mirrors, picture, smokes, view } = set;
        const { look } = picture;
        const slots = Array.from({ length: GLOWS_MAX }, (_, index) => picture.glows[index]);
        this.gpu.draw_over(targets.light);
        this.gpu.use(this.programs.compose, {
            ...read_rays(view),
            u_floor: mirrors ? look.floor : 0,
            u_floor_edge: look.floor_edge,
            u_glow_spots: slots.flatMap((glow) => (glow ? read_glow(glow, view) : [0, 0, 0, 0])),
            u_glow_tints: slots.flatMap((glow) => (glow ? [...glow.tint] : [0, 0, 0])),
            u_haze: targets.calm.image,
            u_haze_deep: look.haze_deep,
            u_haze_middle: look.haze_middle,
            u_haze_pale: look.haze_pale,
            u_night: look.night,
            u_picture: targets.picture.image,
            u_power: look.lamp_power * picture.haze,
            u_smoke: targets.smoke.image,
            u_smoke_back: scale(look.smoke_back, picture.haze),
            u_smoke_front: scale(look.smoke_front, picture.front),
            u_smoky: smokes.length,
            u_split: look.split,
            u_under: targets.under.image,
            u_veil: look.veil,
        });
        this.gpu.draw_pane();
    }

    private draw_picture(set: Set, targets: Targets): void {
        assert(set.picture.casts.length > 0, 'the list of casts is empty');
        assert(targets.deep.width > 0, 'the width of the deep target is not positive');

        this.draw_players(set, targets.deep, 1);
        this.gpu.resolve(targets.deep, targets.picture);
    }

    private draw_players(set: Set, target: TargetDeep, flip: number): void {
        assert(set.view.lens[1] > 0, 'the view height is not positive');
        assert(target.width > 0, 'the target width is not positive');
        assert(Math.abs(flip) === 1, 'the flip factor is not 1 or -1');

        const { gl } = this.gpu;
        const { picture, view } = set;
        const { place, power } = picture.flame ?? FLAME_NONE;
        const players = flip > 0 ? set.players : set.mirrored;
        this.draw_bodies(set, target, flip);
        gl.depthFunc(gl.GREATER);
        this.gpu.use(this.programs.fill, { u_light: BLACK });
        this.gpu.draw_pane();
        gl.depthFunc(gl.LESS);
        gl.enable(gl.BLEND);

        const paint = {
            u_eye: view.eye,
            u_flame: [...place, power],
            u_flip: flip,
            u_grain: this.grain,
            u_tones: picture.look.tones,
            u_view: view.matrix,
        };

        for (const { cast, far } of players) {
            const tones = cast.tones ?? picture.look.tones;
            cast.draw_paint(this.programs.paint, { ...paint, u_tones: tones }, far);
        }

        const all_far = players.every(({ far }) => far);

        for (const ink of picture.inks) ink.draw_paint(this.programs.paint, paint, all_far);

        gl.depthMask(true);
    }

    private draw_shade(set: Set): void {
        assert(set.lamp_view.lens[1] > 0, 'the view height of the lamp is not positive');
        assert(this.shade.image.handle !== null, 'the handle of the shadow texture is null');

        const { gl } = this.gpu;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shade.buffer);
        gl.viewport(0, 0, SHADE_SIZE, SHADE_SIZE);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clear(gl.DEPTH_BUFFER_BIT);

        const u_view = set.lamp_view.matrix;
        const values = { u_flip: 1, u_light: BLACK, u_shrink: 0, u_view };

        for (const { cast } of set.shaded) cast.draw_body(this.programs.body, values, true);
    }

    private draw_smoke(set: Set, { smoke }: Targets): void {
        assert(set.smokes.length > 0, 'the list of smoke ribbons is empty');
        assert(smoke.depth !== null, 'the smoke target has no depth buffer');

        const { gl } = this.gpu;
        const { eye, matrix } = set.view;
        this.draw_bodies(set, smoke, 1);
        gl.enable(gl.BLEND);

        for (const ribbon of set.smokes) {
            ribbon.draw(this.programs.ribbon, { ...set.lit, u_eye: eye, u_view: matrix });
        }

        gl.depthMask(true);
        gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    }

    private draw_under(set: Set, { under, under_deep }: Targets): void {
        assert(set.picture.casts.length > 0, 'the list of casts is empty');
        assert(under.width === under_deep.width, 'the widths of the reflection targets differ');

        this.draw_players(set, under_deep, -1);
        this.gpu.resolve(under_deep, under);
        this.gpu.fill_levels(under.image);
    }

    private drop_targets(targets: Targets): void {
        assert(targets.picture.width > 0, 'the width of the picture target is not positive');

        const { calm, deep, glow, haze, light, picture, smoke, soft, under, under_deep } = targets;

        for (const target of [calm, glow, haze, light, picture, smoke, soft, under]) {
            this.gpu.drop_target(target);
        }

        for (const target of [deep, under_deep]) this.gpu.drop_target_deep(target);
    }

    private read_targets(): Targets {
        const { height, width } = this.gpu.gl.canvas;
        const { targets } = this;
        const same = targets?.picture.width === width && targets.picture.height === height;

        if (targets) {
            if (same) return targets;

            this.drop_targets(targets);
        }

        this.targets = this.create_targets({ height, width });

        return this.targets;
    }
}
