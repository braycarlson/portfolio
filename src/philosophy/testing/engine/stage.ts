import { assert } from '@/assert';
import { at, is_vector, type Pair } from '@/philosophy/engine/vector';
import type { Atlas } from './atlas';
import { Crowd, type Layer } from './crowd';
import type { Copies, Gpu, Picture, Size, Uniforms } from './gpu';
import type {
    AreaName,
    Beam,
    Contact,
    Halo,
    Lamp,
    Moment,
    Motes,
    Trail,
    Water,
} from './moment';
import { LAMPS_MOST } from './parts';
import {
    BLOOMS,
    create_pictures,
    drop_pictures,
    find_disc,
    is_same,
    type Pictures,
} from './pictures';
import type { Programs } from './programs';
import type { Scenery } from './scenery';
import { create_view, DISTANCE, FAR, NEAR, PITCH, type Camera, type View } from './view';
import { PERIOD } from './wrap';

export const FIELD = Object.freeze([-2400, -1500, 2400, 1200] as const);

const BAND_BACK = 110;
const BAND_FRONT: Pair = Object.freeze([90, 150] as const);
const BAND_WET: Pair = Object.freeze([420, 620] as const);
const BEAMS_MOST = 32;
const CONTACTS_MOST = 256;
const CURTAIN_DEEP = -1050;
const CURTAIN_SIZE = 2;
const DASHES: Pair = Object.freeze([9, 22] as const);
const DISC = Object.freeze({ far: 0.017, fore: 0.013 });
const DRY = Object.freeze<Water>({ clear: 0, deep: [0, 0, 0], shine: 0, waves: 0 });
const DRY_FAR = 1e6;
const DRY_CANAL: Pair = Object.freeze([0, -DRY_FAR] as const);
const FORE_QUIET = Object.freeze([0.8, 0.62] as const);
const GROUND_SLANT = Math.sin(PITCH);
const HALOS_MOST = 64;
const LEVEL_FAR = 2;
const LAMPS_CASTING = 2;
const LENS = Object.freeze([DISTANCE, 40, 240, 420] as const);
const MOTES_MOST = 2000;

const NOBODY_LOOKS = Object.freeze<Seen>({ center: [0, 0], lean: [0, 0], shut: 1, stay: 0 });

const OPEN_SKY: Readonly<Record<AreaName, number>> = Object.freeze({
    caves: 0,
    forest: 0,
    mountains: 1,
    town: 1,
});

const PASSES = Object.freeze(['behind', 'nearby', 'lights'] as const);
const SOLID: Pair = Object.freeze([1, 1] as const);
const SWARMS_MOST = 8;
const TINY = Object.freeze<Size>({ height: 16, width: 16 });
const TOUCH_LEAN = 1.7;
const TRAILS_MOST = 2048;
const TRAIL_HIGH = 0.5;

export interface Seen {
    readonly center: Pair;
    readonly lean: Pair;
    readonly shut: number;
    readonly stay: number;
}

interface Shot {
    readonly moment: Moment;
    readonly pictures: Pictures;
    readonly shared: Uniforms;
}

export class Stage {
    public readonly gpu: Gpu;
    private readonly atlas: Atlas;
    private readonly beams: Copies;
    private readonly contacts: Copies;
    private readonly crowd: Crowd;
    private readonly halos: Copies;
    private readonly lamp_places = new Float32Array(LAMPS_MOST * 4);
    private readonly lamp_tints = new Float32Array(LAMPS_MOST * 3);
    private pictures: Pictures | null = null;
    private readonly programs: Programs;
    private readonly scenery: Scenery;
    private readonly trails: Copies;

    constructor(gpu: Gpu, programs: Programs, atlas: Atlas, scenery: Scenery) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(atlas.colors !== atlas.reliefs, 'the color and relief textures are the same');
        assert(programs.sprite.slots.length > 0, 'the sprite program has no uniforms');
        assert(scenery.leaves.size[0] > 0, 'the width of the leaves texture is not positive');

        this.atlas = atlas;
        this.beams = gpu.create_copies(BEAMS_MOST, 2);
        this.contacts = gpu.create_copies(CONTACTS_MOST, 1);
        this.crowd = new Crowd(gpu);
        this.gpu = gpu;
        this.halos = gpu.create_copies(HALOS_MOST, 2);
        this.programs = programs;
        this.scenery = scenery;
        this.trails = gpu.create_copies(TRAILS_MOST, 4);
    }

    public draw(moment: Moment, seen: Seen, pictures: Pictures = this.fit()): void {
        assert(moment.time >= 0, 'the scene time is negative');
        assert(seen.shut <= 1, 'the fade to black is greater than 1');
        assert(pictures.scene.width > 0, 'the picture width is not positive');

        this.paint(moment, seen, pictures);
        this.develop(moment, pictures, seen, null);
    }

    public keep(moment: Moment, seen: Seen, pictures: Pictures = this.fit()): void {
        assert(moment.time >= 0, 'the scene time is negative');
        assert(seen.stay === 0, 'the share of the previous picture is not 0');
        assert(pictures.scene.width > 0, 'the picture width is not positive');

        this.paint(moment, seen, pictures);
        this.develop(moment, pictures, seen, pictures.before);
    }

    public finish(): void {
        const { gl } = this.gpu;
        assert(!gl.isContextLost(), 'the WebGL context is lost');

        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }

    public async rehearse(
        moments: readonly Moment[],
        run: (pass: () => void) => Promise<void>,
    ): Promise<void> {
        assert(moments.length > 0, 'the list of moments is empty');
        assert(typeof run === 'function', 'the run callback is not a function');

        const pictures = create_pictures(this.gpu, TINY);

        for (const moment of moments) {
            const shot = this.set_up(moment, NOBODY_LOOKS, pictures);

            for (const pass of PASSES) await run(() => { this.draw_pass(pass, shot); });

            await run(() => {
                this.develop(moment, pictures, NOBODY_LOOKS, pictures.before);
                this.develop(moment, pictures, NOBODY_LOOKS, null);
            });
        }

        drop_pictures(this.gpu, pictures);
    }

    private blend(source: number, target: number, draw: () => void): void {
        assert(source >= 0, 'the source blend factor is negative');
        assert(target >= 0, 'the destination blend factor is negative');

        const { gl } = this.gpu;
        gl.enable(gl.BLEND);
        gl.blendFunc(source, target);
        draw();
        gl.disable(gl.BLEND);
    }

    private develop(
        { mood }: Moment,
        { before, blooms, scene, veil }: Pictures,
        { shut, stay }: Seen,
        target: Picture | null,
    ): void {
        assert(mood.exposure > 0, 'the exposure is not positive');
        assert(blooms.length > 1, 'the number of bloom pictures is less than 2');
        assert(before.width === scene.width, 'the previous picture and the scene differ in width');
        assert(veil.width < scene.width, 'the veil is not narrower than the scene');
        assert(shut >= 0, 'the fade to black is negative');
        assert(stay <= 1, 'the share of the previous picture is greater than 1');
        assert(target === null || stay === 0, 'the share is not 0 although a target is given');

        const { gpu, programs } = this;
        const { gl } = gpu;

        for (const [index, bloom] of blooms.entries()) {
            const { image } = index === 0 ? scene : at(blooms, index - 1);
            gpu.draw_anew(bloom);
            gpu.use(programs.down, { u_picture: image });
            gpu.draw_pane();
        }

        this.blend(gl.ONE, gl.ONE, () => {
            for (let index = blooms.length - 1; index > 0; index -= 1) {
                gpu.draw_into(at(blooms, index - 1));
                gpu.use(programs.up, { u_picture: at(blooms, index).image });
                gpu.draw_pane();
            }
        });

        gpu.draw_into(target);

        gpu.use(programs.develop, {
            u_before: target ? scene.image : before.image,
            u_bloom: at(blooms, 0).image,
            u_grade: [mood.bloom / BLOOMS, mood.exposure, mood.vignette, mood.rich],
            u_picture: scene.image,
            u_shadow_tint: mood.shadow,
            u_shut: shut,
            u_stay: stay,
            u_veil: veil.image,
        });

        gpu.draw_pane();
    }

    private draw_crowd(
        name: 'sprite' | 'sprite_far',
        layers: readonly Layer[],
        shared: Uniforms,
    ): void {
        assert(name.length > 0, 'the program name is empty');
        assert(layers.length > 0, 'the list of layers is empty');
        assert('u_view' in shared, 'the uniform u_view is missing');

        const { atlas, gpu, programs } = this;

        gpu.use(programs[name], {
            ...shared,
            u_colors: atlas.colors,
            u_reliefs: atlas.reliefs,
        });

        for (const { copies, count } of layers) {
            if (count > 0) gpu.draw_copies(copies, count);
        }
    }

    private draw_far(moment: Moment, { far, shades }: Pictures, shared: Uniforms): void {
        assert(moment.mood.fog.length === 4, 'the fog does not have 4 values');
        assert(far.depth !== null, 'the depth texture is null');
        assert(shades.width > 0, 'the width of the shadow picture is not positive');
        assert('u_view' in shared, 'the uniform u_view is missing');

        const { crowd, gpu, programs } = this;
        const { gl } = gpu;
        const { mood, water } = moment;
        const there = { ...shared, ...this.look_at_land(moment, shades) };
        const layers = [crowd.roam, crowd.far];
        gpu.draw_anew(far);
        gl.depthMask(true);
        gl.clearColor(mood.fog[0], mood.fog[1], mood.fog[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);

        if (!water) this.draw_crowd('sprite_far', layers, shared);

        gpu.use(water ? programs.ground : programs.ground_dry, there);
        gpu.draw_leaves(1);
        gpu.use(programs.curtain, { ...there, u_open: OPEN_SKY[moment.area] });
        gpu.draw_leaves(1);

        if (water) {
            this.mirror('mirror', layers, shared, LEVEL_FAR);
            this.draw_crowd('sprite_far', layers, shared);
        }

        gl.disable(gl.DEPTH_TEST);
    }

    private draw_fore({ fore, veil }: Pictures, shared: Uniforms): void {
        assert(fore.width === veil.width, 'the foreground and the veil differ in width');
        assert('u_view' in shared, 'the uniform u_view is missing');

        const { crowd, gpu, programs } = this;
        const { gl } = gpu;
        const bare = crowd.fore.count === 0;
        gpu.draw_anew(bare ? veil : fore);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        if (bare) return;

        this.blend(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, () => {
            this.draw_crowd('sprite', [crowd.fore], shared);
        });

        gpu.draw_anew(veil);

        gpu.use(programs.veil, {
            u_disc: find_disc(fore, DISC.fore),
            u_picture: fore.image,
            u_quiet: FORE_QUIET,
        });

        gpu.draw_pane();
    }

    private draw_near(moment: Moment, pictures: Pictures, shared: Uniforms): void {
        assert(moment.sprites.length > 0, 'the list of sprites is empty');
        assert(pictures.scene.depth !== null, 'the depth texture of the scene is null');
        assert('u_view' in shared, 'the uniform u_view is missing');

        const { crowd, gpu, programs } = this;
        const { far, scene, shades, soft } = pictures;
        const { gl } = gpu;
        const { mood, sharp, water } = moment;
        const front = water?.front ? BAND_WET : BAND_FRONT;
        assert(far.depth !== null, 'the depth texture is null');

        const here = {
            ...shared,
            ...this.look_at_land(moment, shades),
            u_band: [sharp - BAND_BACK, sharp, ...front],
            u_far_depth: far.depth,
            u_field: [FIELD[0], sharp - BAND_BACK, FIELD[2], front[1]],
            u_pixel: [1 / scene.width, 1 / scene.height],
            u_planes: [NEAR, FAR],
        };

        gpu.draw_anew(scene);
        gl.depthMask(true);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.ALWAYS);

        gpu.use(programs.distance, {
            u_depth: far.depth,
            u_focus: DISTANCE,
            u_mist: mood.mist,
            u_picture: far.image,
            u_planes: [NEAR, FAR],
            u_quiet: mood.quiet,
            u_soft: soft.image,
        });

        gpu.draw_pane();

        this.blend(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, () => {
            gpu.use(programs.ground_near, here);
            gpu.draw_leaves(1);
        });

        gl.depthFunc(gl.LEQUAL);

        if (water?.canal ?? water?.front) {
            this.mirror('mirror_near', [crowd.roam, crowd.far], here, LEVEL_FAR);
            this.mirror('mirror_near', [crowd.near], here, 0);
        }

        this.blend(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, () => {
            this.draw_crowd('sprite', [crowd.near], shared);
        });
    }

    private draw_lights(moment: Moment, { far, scene }: Pictures, shared: Uniforms): void {
        assert(moment.beams.length <= BEAMS_MOST, 'the number of beams exceeds the maximum');
        assert(moment.halos.length <= HALOS_MOST, 'the number of halos exceeds the maximum');
        assert(moment.motes.length <= SWARMS_MOST, 'the number of swarms exceeds the maximum');
        assert(moment.trails.length <= TRAILS_MOST, 'the number of trails exceeds the maximum');
        assert(far.depth !== null, 'the depth texture is null');
        assert(scene.depth !== null, 'the depth texture of the scene is null');
        assert('u_view' in shared, 'the uniform u_view is missing');

        const { gpu, programs } = this;
        const { gl } = gpu;
        const { beams, camera, halos, motes, sharp, trails } = moment;

        const air = {
            ...shared,
            u_far_depth: far.depth,
            u_lens: LENS,
            u_planes: [NEAR, FAR],
            u_sharp: sharp,
            u_spread: camera.tall * DISC.far,
        };

        gpu.draw_into(scene);
        gl.depthMask(false);

        this.blend(gl.ONE, gl.ONE, () => {
            if (beams.length > 0) {
                gpu.use(programs.beam, shared);
                gpu.draw_copies(this.beams, beams.length);
            }

            if (halos.length > 0) {
                gpu.use(programs.halo, shared);
                gpu.draw_copies(this.halos, halos.length);
            }

            const lines = this.send_trails(trails);

            if (lines > 0) {
                gpu.use(programs.trail, shared);
                gpu.draw_copies(this.trails, lines);
            }

            for (const swarm of motes) this.draw_motes(swarm, air);
        });

        gl.depthMask(true);
        gl.disable(gl.DEPTH_TEST);
        gpu.forget_depth(scene);
    }

    private draw_motes(motes: Motes, shared: Uniforms): void {
        assert(motes.count > 0, 'the number of motes is not positive');
        assert(motes.count <= MOTES_MOST, 'the number of motes exceeds the maximum');
        assert('u_view' in shared, 'the uniform u_view is missing');

        const { gpu, programs } = this;
        const { count, drift = [0, 0, 0], high, long = 0, low } = motes;
        const { seed, size, speed, tint, twinkle } = motes;

        gpu.use(programs.motes, {
            ...shared,
            u_drift: drift,
            u_high: high,
            u_long: long,
            u_low: low,
            u_manner: [size, speed, twinkle, seed],
            u_tint: tint,
        });

        gpu.draw_leaves(count);
    }

    private draw_pass(pass: typeof PASSES[number], { moment, pictures, shared }: Shot): void {
        assert(PASSES.includes(pass), 'the render pass is unknown');
        assert(moment.sprites.length > 0, 'the list of sprites is empty');
        assert(pictures.scene.width > 0, 'the picture width is not positive');
        assert('u_view' in shared, 'the uniform u_view is missing');

        switch (pass) {
            case 'behind':
                this.draw_shades(moment, pictures.shades, shared);
                this.draw_far(moment, pictures, shared);
                break;
            case 'nearby':
                this.soften(pictures);
                this.draw_fore(pictures, shared);
                this.draw_near(moment, pictures, shared);
                break;
            case 'lights':
                this.draw_lights(moment, pictures, shared);
                break;
            default:
                throw new Error(`The pass ${String(pass)} does not exist.`);
        }
    }

    private draw_shades(
        { contacts, lamps, mood }: Moment,
        shades: Picture,
        shared: Uniforms,
    ): void {
        assert(contacts.length <= CONTACTS_MOST, 'the number of contacts exceeds the maximum');
        assert(lamps.length <= LAMPS_MOST, 'the number of lamps exceeds the maximum');
        assert(mood.sun[1] > 0, 'the sun is not above the horizon');
        assert(shades.width > 0, 'the width of the shadow picture is not positive');
        assert('u_view' in shared, 'the uniform u_view is missing');

        const { atlas, crowd, gpu, programs } = this;
        const { gl } = gpu;
        gpu.draw_anew(shades);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.MAX);
        gl.blendFunc(gl.ONE, gl.ONE);

        if (contacts.length > 0) {
            gpu.use(programs.contact, shared);
            gpu.draw_copies(this.contacts, contacts.length);
        }

        const everyone = [crowd.far, crowd.near, crowd.fore];

        const sources = [
            { channel: [0, 0, 0, 1], from: [0, 1, -TOUCH_LEAN, -1], layers: everyone },
            { channel: [1, 0, 0, 0], from: [...mood.sun, 0], layers: everyone },
            ...lamps.slice(0, LAMPS_CASTING).map(({ place }, index) => ({
                channel: [0, index === 0 ? 1 : 0, index === 0 ? 0 : 1, 0],
                from: [...place, 1],
                layers: [crowd.near],
            })),
        ];

        for (const { channel, from, layers } of sources) {
            gpu.use(programs.shade, {
                ...shared,
                u_channel: channel,
                u_colors: atlas.colors,
                u_from: from,
            });

            for (const { copies, count } of layers) {
                if (count > 0) gpu.draw_copies(copies, count);
            }
        }

        gl.blendEquation(gl.FUNC_ADD);
        gl.disable(gl.BLEND);
    }

    private fit(): Pictures {
        const { gpu, pictures } = this;
        const { gl } = gpu;
        const size = { height: gl.canvas.height, width: gl.canvas.width };
        assert(Math.min(size.width, size.height) > 0, 'the picture size is not positive');

        if (pictures) {
            if (is_same(pictures.scene, size)) return pictures;

            drop_pictures(gpu, pictures);
        }

        const made = create_pictures(gpu, size);
        this.pictures = made;

        return made;
    }

    private look_at_land({ area, lane }: Moment, shades: Picture): Uniforms {
        assert(area.length > 0, 'the area name is empty');
        assert(Number.isFinite(lane), 'the position of the lane is not finite');
        assert(shades.width > 0, 'the width of the shadow picture is not positive');

        const { curtain, ground, ground_relief } = this.scenery.find(area);

        return {
            u_curtain: curtain.image,
            u_field: FIELD,
            u_ground: ground.image,
            u_ground_relief: ground_relief.image,
            u_ground_size: ground.size,
            u_ground_slant: GROUND_SLANT,
            u_hang: [...curtain.size, CURTAIN_DEEP, CURTAIN_SIZE],
            u_lane: lane,
            u_shades: shades.image,
        };
    }

    private mirror(
        name: 'mirror' | 'mirror_near',
        layers: readonly Layer[],
        shared: Uniforms,
        level: number,
    ): void {
        assert(name.length > 0, 'the program name is empty');
        assert(layers.length > 0, 'the list of layers is empty');
        assert('u_view' in shared, 'the uniform u_view is missing');
        assert(level >= 0, 'the level is negative');

        const { atlas, gpu, programs } = this;
        const { gl } = gpu;
        gl.disable(gl.DEPTH_TEST);

        this.blend(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, () => {
            gpu.use(programs[name], {
                ...shared,
                u_colors: atlas.colors,
                u_ground_slant: GROUND_SLANT,
                u_level: level,
            });

            for (const { copies, count } of layers) {
                if (count > 0) gpu.draw_copies(copies, count);
            }
        });

        gl.enable(gl.DEPTH_TEST);
    }

    private paint(moment: Moment, seen: Seen, pictures: Pictures): void {
        assert(moment.sprites.length > 0, 'the list of sprites is empty');
        assert(seen.shut >= 0, 'the fade to black is negative');
        assert(pictures.scene.width > 0, 'the picture width is not positive');

        const shot = this.set_up(moment, seen, pictures);

        for (const pass of PASSES) this.draw_pass(pass, shot);
    }

    private send_marks({ beams, contacts, halos }: Moment): void {
        assert(beams.length <= BEAMS_MOST, 'the number of beams exceeds the maximum');
        assert(contacts.length <= CONTACTS_MOST, 'the number of contacts exceeds the maximum');
        assert(halos.length <= HALOS_MOST, 'the number of halos exceeds the maximum');

        const { gpu } = this;

        for (const [index, beam] of beams.entries()) write_beam(this.beams.values, index, beam);

        for (const [index, contact] of contacts.entries()) {
            write_contact(this.contacts.values, index, contact);
        }

        for (const [index, halo] of halos.entries()) write_halo(this.halos.values, index, halo);

        gpu.send_copies(this.beams, beams.length);
        gpu.send_copies(this.contacts, contacts.length);
        gpu.send_copies(this.halos, halos.length);
    }

    private send_trails(trails: readonly Trail[]): number {
        assert(trails.length <= TRAILS_MOST, 'the number of trails exceeds the maximum');

        const { stride, values } = this.trails;
        let count = 0;

        for (const { dashed = false, points, power, tint, wide } of trails) {
            const dashes = dashed ? DASHES : SOLID;
            let begun = 0;

            for (let index = 1; index < points.length; index += 1) {
                const [from, to] = [at(points, index - 1), at(points, index)];
                const ends = [index === 1 ? 1 : 0, index === points.length - 1 ? 1 : 0];
                assert(count < TRAILS_MOST, 'the number of trail segments exceeds the maximum');

                values.set([
                    ...from,
                    ...to,
                    ...tint,
                    power,
                    wide,
                    TRAIL_HIGH,
                    ...ends,
                    begun,
                    ...dashes,
                ], count * stride);

                begun += Math.hypot(to[0] - from[0], to[1] - from[1]);
                count += 1;
            }
        }

        this.gpu.send_copies(this.trails, count);
        assert(count <= TRAILS_MOST, 'the number of trail segments exceeds the maximum');

        return count;
    }

    private set_up(moment: Moment, seen: Seen, pictures: Pictures): Shot {
        assert(moment.way >= 0, 'the distance is negative');
        assert(moment.lamps.length <= LAMPS_MOST, 'the number of lamps exceeds the maximum');
        assert(Math.abs(seen.center[0]) < 2, 'the x coordinate of the view center is out of range');
        assert(pictures.scene.height > 0, 'the picture height is not positive');

        const { height, width } = pictures.scene;
        const { center, lean } = seen;
        const view = create_view(moment.camera, { aspect: width / height, center, lean });
        const shared = this.share(moment, view);
        this.crowd.gather(moment, find_reach(moment.camera, width / height, center));
        this.send_marks(moment);

        return { moment, pictures, shared };
    }

    private share(moment: Moment, { eye, matrix, slant }: View): Uniforms {
        assert(moment.time >= 0, 'the scene time is negative');

        const { lamps, mood, time, way } = moment;
        const { water } = moment;
        const { clear, deep, low = 0, shine, waves } = water ?? DRY;
        const [middle, half] = water?.canal ?? DRY_CANAL;
        assert(lamps.length <= LAMPS_MOST, 'the number of lamps exceeds the maximum');
        assert(mood.fog_reach[0] > 0, 'the start distance of the fog is not positive');
        assert(way >= 0, 'the distance is negative');
        assert(eye[1] > 0, 'the camera is not above the ground');
        assert(slant[1] > 0, 'the sine of the camera pitch is not positive');
        assert(matrix.length === 16, 'the view matrix does not have 16 elements');

        this.lamp_places.fill(0);
        this.lamp_tints.fill(0);

        for (const [index, lamp] of lamps.entries()) this.write_lamp(index, lamp);

        return {
            u_beam_tint: mood.beam,
            u_calm: mood.calm,
            u_dapple: mood.dapple,
            u_deep: deep,
            u_eye: eye,
            u_far: mood.far,
            u_fog: mood.fog,
            u_fog_reach: mood.fog_reach,
            u_glow: mood.glow,
            u_lamp_tints: this.lamp_tints,
            u_lamps: this.lamp_places,
            u_leaves: this.scenery.leaves.image,
            u_sky: mood.sky,
            u_slant: slant,
            u_soil: mood.soil,
            u_sun: mood.sun,
            u_sun_tint: mood.sun_tint,
            u_time: time,
            u_view: matrix,
            u_water: [water?.back ?? -DRY_FAR, water?.front ?? DRY_FAR, middle, half],
            u_water_look: [shine, waves, clear, low],
            u_way: way % PERIOD,
            u_wind: time,
        };
    }

    private soften({ far, known, soft }: Pictures): void {
        assert(far.depth !== null, 'the depth texture is null');
        assert(known.width === soft.width, 'the input and the output of the blur differ in width');

        const { gpu, programs } = this;
        gpu.draw_anew(known);

        gpu.use(programs.half, {
            u_depth: far.depth,
            u_lens: LENS,
            u_picture: far.image,
            u_planes: [NEAR, FAR],
        });

        gpu.draw_pane();
        gpu.draw_anew(soft);
        gpu.use(programs.soften, { u_disc: find_disc(known, DISC.far), u_picture: known.image });
        gpu.draw_pane();
    }

    private write_lamp(index: number, { place, reach, tint }: Lamp): void {
        assert(index < LAMPS_MOST, 'the lamp index is out of range');
        assert(is_vector(place, tint), 'the position or color of the lamp is not a valid vector');
        assert(reach > 0, 'the reach of the lamp is not positive');

        this.lamp_places.set([...place, reach], index * 4);
        this.lamp_tints.set(tint, index * 3);
    }
}

function find_reach({ focus, tall }: Camera, aspect: number, center: Pair): Pair {
    assert(is_vector(focus), 'the camera focus is not a valid vector');
    assert(tall > 0, 'the view height of the camera is not positive');
    assert(aspect > 0, 'the aspect ratio is not positive');
    assert(Math.abs(center[0]) < 2, 'the x coordinate of the view center is out of range');

    const half = tall / 2 * aspect;

    return [focus[0] - (1 + center[0]) * half, focus[0] + (1 - center[0]) * half];
}

function write_beam(values: Float32Array, index: number, beam: Beam): void {
    assert(values.length > index * 8, 'the buffer is too small for the beam');
    assert(index >= 0, 'the beam index is negative');
    assert(beam.wide > 0, 'the width of the beam is not positive');

    const { place, seed, strands, strength, tall, wide } = beam;
    values.set([...place, wide, tall, strength, strands, seed], index * 8);
}

function write_contact(values: Float32Array, index: number, contact: Contact): void {
    assert(values.length > index * 4, 'the buffer is too small for the contact');
    assert(index >= 0, 'the contact index is negative');
    assert(contact.share >= 0, 'the strength of the contact shadow is negative');

    const { place, share, wide } = contact;
    values.set([place[0], place[1], wide, share], index * 4);
}

function write_halo(values: Float32Array, index: number, halo: Halo): void {
    assert(values.length > index * 8, 'the buffer is too small for the halo');
    assert(index >= 0, 'the halo index is negative');
    assert(halo.power >= 0, 'the power of the halo is negative');

    const { place, power, size, tint } = halo;
    values.set([...place, size, ...tint, power], index * 8);
}
