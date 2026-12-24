import {
    dot,
    is_vector,
    normalize,
    scale,
    subtract,
    VECTOR_ZERO,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { create_air } from './air';
import { Ribbon, type Source, type Stir } from './ribbon';
import { read_puffs, SOURCE_NONE } from './smoke';
import { create_view, read_rays, type View } from './view';
import type { Gpu, Target, TargetDeep, TargetSize, Texture, Uniforms } from './gpu';
import type { Programs } from './programs';
import type { Flame, Glow, Picture } from './scene';

const FLAME_NONE: Flame = Object.freeze({ place: VECTOR_ZERO, power: 0 });
const GLOWS_MAX = 8;
const GRAIN_LAYER = 0.37;
const GRAIN_SIZE = 512;
const SAMPLES = 4;
const SHADE_SIZE = 1536;
const SHRINK = 0.045;

const PUFF = Object.freeze({ body: 0.044, dense: 1.5, ring: 0.07 });
const THREAD = Object.freeze({ body: 0.0125, dense: 9, ring: 0.034 });

interface Set {
    readonly lamp_view: View;
    readonly lit: Uniforms;
    readonly picture: Picture;
    readonly view: View;
}

interface Shade {
    readonly buffer: WebGLFramebuffer;
    readonly image: Texture;
}

interface Targets {
    readonly calm: Target;
    readonly deep: TargetDeep;
    readonly haze: Target;
    readonly light: Target;
    readonly picture: Target;
    readonly soft: Target;
    readonly under: Target;
    readonly under_deep: TargetDeep;
}

function create_set(picture: Picture, shade: Texture, aspect: number): Set {
    assert(picture.casts.length > 0, 'there is nobody to draw');
    assert(shade.handle !== null, 'the lamp casts no shadows');
    assert(aspect > 0, 'the picture has no width');

    const { blades, cone, fan, fill, lamp, lamp_goal, shade_angle, shade_goal } = picture.look;
    const lamp_shot = { angle: shade_angle, eye: lamp, goal: shade_goal, shift: [0, 0] as const };
    const lamp_view = create_view(lamp_shot, 1);

    return {
        lamp_view,
        lit: {
            u_blades: blades,
            u_cone: cone,
            u_fan: picture.time * fan,
            u_fill: fill,
            u_lamp: lamp,
            u_lamp_view: lamp_view.matrix,
            u_lamp_way: normalize(subtract(lamp_goal, lamp)),
            u_shade: shade,
            u_time: picture.time,
        },
        picture,
        view: create_view(picture.shot, aspect),
    };
}

function read_glow({ halo, place, size }: Glow, view: View): readonly number[] {
    assert(is_vector(place), 'a glow is somewhere');
    assert(size > 0, 'a glow has a size');
    assert(halo >= 0, 'a halo is never negative');
    assert(view.lens[1] > 0, 'the view has no height');

    const { ahead, eye, lens, right, up } = view;
    const path = subtract(place, eye);
    const far = dot(path, ahead);
    const across = dot(path, right) / far / lens[0] + lens[2];
    const above = dot(path, up) / far / lens[1] + lens[3];

    return [across * 0.5 + 0.5, above * 0.5 + 0.5, size / (far * lens[1] * 2), halo];
}

export class Stage {
    private readonly gpu: Gpu;
    private readonly grain: Texture;
    private readonly mist: Texture;
    private readonly programs: Programs;
    private readonly shade: Shade;
    private readonly smokes: readonly Ribbon[];
    private fade = 0;
    private sources: readonly Source[] = [];
    private targets: Targets | null = null;

    constructor(gpu: Gpu, programs: Programs) {
        assert(!gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(programs.paint.slots.length > 0, 'the paint program is missing');

        this.gpu = gpu;
        this.programs = programs;
        this.mist = create_air(gpu, programs.mist, 96);

        const flow = create_air(gpu, programs.flow, 64);

        this.smokes = [THREAD, PUFF].map((look) => (
            new Ribbon(gpu, programs.drift, flow, look)
        ));
        this.grain = this.create_grain();
        this.shade = this.create_shade();
    }

    public advance({ passed, smokes, time }: Picture, stir: Stir): void {
        assert(passed >= 0, 'time ran backwards');
        assert(smokes.length <= this.smokes.length, 'there is too much smoke');
        assert(Number.isFinite(time), 'the time is not a number');
        assert(stir.strength >= 0, 'a stir is never negative');

        if (passed === 0) return;

        for (const [index, ribbon] of this.smokes.entries()) {
            const last = this.sources[index] ?? SOURCE_NONE;
            const next = smokes[index] ?? SOURCE_NONE;

            for (const puff of read_puffs(last, next, passed, time)) {
                ribbon.advance(puff.spent, puff.time, puff.source, stir);
            }
        }

        this.sources = smokes.map((source) => source ?? SOURCE_NONE);
    }

    public clear(): void {
        this.sources = [];

        for (const ribbon of this.smokes) ribbon.clear();
    }

    public draw(picture: Picture, fade: number): void {
        assert(picture.casts.length > 0, 'there is nobody to draw');
        assert(fade >= 0, 'the picture is darker than black');

        const targets = this.read_targets();
        const { height, width } = targets.picture;
        const set = create_set(picture, this.shade.image, width / height);
        this.fade = fade;

        for (const part of [...picture.casts, ...picture.inks]) part.send();

        this.draw_shade(set);
        this.draw_picture(set, targets);
        this.draw_under(set, targets);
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
        const target = this.gpu.create_target({ height: GRAIN_SIZE, width: GRAIN_SIZE }, 8);
        this.gpu.draw_into(target);
        this.gpu.use(this.programs.mist, { u_layer: GRAIN_LAYER });
        this.gpu.draw_pane();
        gl.bindTexture(gl.TEXTURE_2D, target.image.handle);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
        gl.generateMipmap(gl.TEXTURE_2D);

        return target.image;
    }

    private create_shade(): Shade {
        const { gl } = this.gpu;
        const handle = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, handle);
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
        assert(Math.min(height, width) > 0, 'there is nothing to draw into');

        const half = { height: Math.ceil(height / 2), width: Math.ceil(width / 2) };

        return {
            calm: this.gpu.create_target(half),
            deep: this.gpu.create_target_deep({ height, width }, SAMPLES),
            haze: this.gpu.create_target(half),
            light: this.gpu.create_target({ height, width }),
            picture: this.gpu.create_target({ height, width }),
            soft: this.gpu.create_target(half, 8),
            under: this.gpu.create_target(half, 7),
            under_deep: this.gpu.create_target_deep(half, SAMPLES),
        };
    }

    private draw_grade({ picture }: Set, { light, soft }: Targets): void {
        assert(picture.look.glow >= 0, 'the glow is never negative');
        assert(light.width > 0, 'there is no light to grade');
        assert(soft.width > 0, 'there is nothing to blur into');

        const { gl } = this.gpu;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, light.buffer);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, soft.buffer);
        gl.blitFramebuffer(
            0,
            0,
            light.width,
            light.height,
            0,
            0,
            soft.width,
            soft.height,
            gl.COLOR_BUFFER_BIT,
            gl.LINEAR,
        );
        gl.bindTexture(gl.TEXTURE_2D, soft.image.handle);
        gl.generateMipmap(gl.TEXTURE_2D);

        this.gpu.draw_into(null);
        this.gpu.use(this.programs.grade, {
            u_fade: this.fade,
            u_glow: picture.look.glow,
            u_picture: light.image,
            u_soft: soft.image,
            u_time: picture.time,
        });
        this.gpu.draw_pane();
    }

    private draw_haze({ lit, picture, view }: Set, { calm, haze }: Targets): void {
        assert('u_lamp' in lit, 'the haze has no lamp');
        assert(picture.look.floor >= 0, 'the floor is never darker than black');
        assert(view.lens[1] > 0, 'the view has no height');
        assert(calm.width === haze.width, 'the two haze targets differ');

        const { gl } = this.gpu;
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        this.gpu.draw_into(haze);
        this.gpu.use(this.programs.haze, {
            ...lit,
            ...read_rays(view),
            u_first: 0,
            u_floor: picture.look.floor,
            u_floor_edge: picture.look.floor_edge,
            u_least: picture.look.mist_least,
            u_mist: this.mist,
            u_split: picture.look.split,
        });
        this.gpu.draw_pane();
        this.gpu.draw_into(calm);
        this.gpu.use(this.programs.calm, { u_picture: haze.image });
        this.gpu.draw_pane();
    }

    private draw_light({ picture, view }: Set, targets: Targets): void {
        assert(picture.glows.length <= GLOWS_MAX, 'there are too many glows');
        assert(view.lens[1] > 0, 'the view has no height');
        assert(targets.light.width > 0, 'there is nothing to light');

        const { look } = picture;
        const slots = Array.from({ length: GLOWS_MAX }, (_, index) => picture.glows[index]);
        this.gpu.draw_into(targets.light);
        this.gpu.use(this.programs.compose, {
            ...read_rays(view),
            u_floor: look.floor,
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
            u_split: look.split,
            u_under: targets.under.image,
            u_veil: look.veil,
        });
        this.gpu.draw_pane();
    }

    private draw_picture(set: Set, targets: Targets): void {
        assert(set.picture.casts.length > 0, 'there is nobody to draw');
        assert(targets.deep.width > 0, 'there is nothing to draw into');

        const { gl } = this.gpu;
        const { picture, view } = set;
        this.draw_players(set, targets.deep, 1);

        for (const ribbon of this.smokes) {
            ribbon.draw(this.programs.ribbon, {
                ...set.lit,
                u_back: scale(picture.look.smoke_back, picture.haze),
                u_eye: view.eye,
                u_front: scale(picture.look.smoke_front, picture.front),
                u_view: view.matrix,
            });
        }

        gl.depthMask(true);
        this.gpu.resolve(targets.deep, targets.picture);
    }

    private draw_players({ picture, view }: Set, target: TargetDeep, flip: number): void {
        assert(picture.casts.length > 0, 'there is nobody to draw');
        assert(view.lens[1] > 0, 'the view has no height');
        assert(target.width > 0, 'there is nothing to draw into');
        assert(Math.abs(flip) === 1, 'a picture is upright or mirrored');

        const { gl } = this.gpu;
        const { place, power } = picture.flame ?? FLAME_NONE;
        const values = { u_flip: flip, u_view: view.matrix };
        this.gpu.draw_into(target);
        gl.depthMask(true);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);

        for (const cast of picture.casts) {
            cast.draw_body(this.programs.body, { ...values, u_shrink: SHRINK });
        }

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);

        for (const part of [...picture.casts, ...picture.inks]) {
            part.draw_paint(this.programs.paint, {
                ...values,
                u_eye: view.eye,
                u_flame: [...place, power],
                u_grain: this.grain,
                u_tones: part.tones ?? picture.look.tones,
            });
        }
    }

    private draw_shade({ lamp_view, picture }: Set): void {
        assert(lamp_view.lens[1] > 0, 'the lamp sees nothing');
        assert(picture.casts.length > 0, 'there is nobody to draw');

        const { gl } = this.gpu;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shade.buffer);
        gl.viewport(0, 0, SHADE_SIZE, SHADE_SIZE);
        gl.depthMask(true);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clear(gl.DEPTH_BUFFER_BIT);

        for (const cast of picture.casts) {
            cast.draw_body(this.programs.body, {
                u_flip: 1,
                u_shrink: 0,
                u_view: lamp_view.matrix,
            });
        }
    }

    private draw_under(set: Set, { under, under_deep }: Targets): void {
        assert(set.picture.casts.length > 0, 'there is nobody to draw');
        assert(under.width === under_deep.width, 'the two reflections differ');

        const { gl } = this.gpu;
        this.draw_players(set, under_deep, -1);
        gl.depthMask(true);
        this.gpu.resolve(under_deep, under);
        gl.bindTexture(gl.TEXTURE_2D, under.image.handle);
        gl.generateMipmap(gl.TEXTURE_2D);
    }

    private drop_targets(targets: Targets): void {
        assert(targets.picture.width > 0, 'there are no targets to drop');

        const { calm, deep, haze, light, picture, soft, under, under_deep } = targets;

        for (const target of [calm, haze, light, picture, soft, under]) {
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
