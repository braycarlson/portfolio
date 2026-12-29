import { assert } from '@/assert';
import { DROP_FLOATS, DROP_TOTAL } from './drops';
import { LruCache } from './lru_cache';
import { POND } from './measures';
import { create_noise } from './noise';
import { PIECE_FLOATS } from './pieces';
import { create_ripple_texture } from './ripples';
import { SHARD_TOTAL } from './shards';
import { TILE_KINDS, Tiles } from './tiles';
import { at } from './vector';
import { WAKE_MEASURES } from './wakes';
import type { Look } from './camera';
import type { Gpu, Program, Target, Uniforms } from './gpu';
import type { SharedName } from './kit';
import type { Pond } from './pond';
import type { Random } from './random';
import type { World } from './world';

const BLOOM_LEVELS = 5;
const BLOOM_SHARE = 0.045;
const BLUR_WIDEST = 3.5;
const BOUNCE_KINDS = Object.freeze([TILE_KINDS.mirrored, TILE_KINDS.sunken, TILE_KINDS.glossy]);
const DUST_SIZE = 2.2;
const DUST_TOTAL = 700;
const EDGE_SAMPLES = 4;
const GRAIN_SIZE = 3;
const SCREENS_MOST = 1;
const SCREENS_MOST_MULTIPASS = 4;
const SHARD_VERTICES = 96;
const WAVE_SHARE_MULTIPASS = 0.5;

export interface KitPrograms {
    readonly bounce: Program | null;
    readonly fog: Program;
    readonly glow: Program | null;
    readonly scene: Program;
    readonly sparks: Program | null;
    readonly sparks_total: number;
}

export interface PictureFrame {
    readonly fade: number;
    readonly grain: number;
    readonly kit: KitPrograms;
    readonly look: Look;
    readonly sparks: Uniforms | null;
    readonly uniforms: Uniforms;
    readonly world: World;
}

export interface SharedPrograms extends Readonly<Record<Exclude<SharedName, 'fxaa'>, Program>> {
    readonly fxaa: Program | null;
}

interface Screen {
    readonly bloom: readonly Target[];
    readonly density: number;
    readonly fog: Target;
    readonly glow: Target;
    readonly haze: Target;
    readonly light: Target | null;
    readonly masks: Target;
    readonly paint: Target;
    readonly scene: Target;
}

function look_uniforms({ basis, eye, frame }: Look): Uniforms {
    assert(basis.length === 9, 'the basis does not have 9 elements');
    assert(eye.length === 3, 'the eye position does not have 3 coordinates');
    assert(frame.length === 4, 'the frame does not have 4 values');

    return { u_basis: basis, u_eye: eye, u_lens: frame };
}

export class Picture {
    private readonly drop_layout: WebGLVertexArrayObject;
    private readonly drop_places: WebGLBuffer;
    private readonly gpu: Gpu;
    private readonly noise: WebGLTexture;
    private readonly plain: WebGLVertexArrayObject;
    private readonly profiles: WebGLTexture;
    private readonly programs: SharedPrograms;
    private screen: Screen | null = null;
    private readonly screens: LruCache<Screen>;
    private readonly shard_layout: WebGLVertexArrayObject;
    private readonly shard_places: WebGLBuffer;
    private readonly table: WebGLTexture;
    private readonly tiles: Tiles;
    private readonly wave: Target;

    constructor(gpu: Gpu, programs: SharedPrograms, table: Float32Array, random: Random) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(Object.keys(programs).length > 0, 'the picture has no programs');
        assert(table.length > 0, 'the table of ring waves is empty');
        assert(typeof random === 'function', 'the random source is not a function');

        const { gl } = gpu;
        this.gpu = gpu;
        this.drop_places = gl.createBuffer();
        this.drop_layout = this.create_drop_layout();
        this.noise = create_noise(gl, random);
        this.plain = gl.createVertexArray();
        this.profiles = this.create_profiles();
        this.programs = programs;

        this.screens = new LruCache(
            programs.fxaa ? SCREENS_MOST_MULTIPASS : SCREENS_MOST,
            this.drop_screen.bind(this),
        );

        this.shard_places = gl.createBuffer();
        this.shard_layout = this.create_shard_layout();
        this.table = create_ripple_texture(gl, table);
        this.wave = this.create_wave(programs.fxaa ? WAVE_SHARE_MULTIPASS : 1);
        this.tiles = new Tiles(gpu, programs, this.plain, this.wave);
    }

    private create_drop_layout(): WebGLVertexArrayObject {
        const { gl } = this.gpu;
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.drop_places);
        gl.bufferData(gl.ARRAY_BUFFER, DROP_TOTAL * DROP_FLOATS * 4, gl.DYNAMIC_DRAW);

        for (const slot of [0, 1]) {
            gl.enableVertexAttribArray(slot);
            gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, DROP_FLOATS * 4, slot * 16);
        }

        return array;
    }

    private create_profiles(): WebGLTexture {
        const { gl } = this.gpu;
        const { wake_columns, wake_total } = WAKE_MEASURES;
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, wake_columns, wake_total);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        return texture;
    }

    private create_screen(width: number, height: number, density: number): Screen {
        assert(Math.min(width, height) > 0, 'the picture size is not positive');
        assert(density > 0, 'the pixel density is not positive');

        const { gpu, programs, tiles } = this;
        const { DEPTH_COMPONENT32F, RGBA16F } = gpu.gl;
        const multipass = programs.fxaa !== null;
        const levels = Math.max(2, Math.round(BLOOM_LEVELS + Math.log2(density)));
        const data = { format: RGBA16F, smooth: false };
        const small = [Math.ceil(width / 4), Math.ceil(height / 4)] as const;
        const reach = { format: DEPTH_COMPONENT32F, smooth: false };
        const soft = { format: RGBA16F, smooth: true };
        const scene = gpu.create_target(width, height, [multipass ? soft : data, reach]);

        return {
            bloom: Array.from({ length: levels }, (_, level) => {
                const wide = Math.max(2, Math.ceil(width / 2 ** (level + 1)));
                const tall = Math.max(2, Math.ceil(height / 2 ** (level + 1)));

                return gpu.create_target(wide, tall, [{ format: gpu.light, smooth: true }]);
            }),
            density,
            fog: gpu.create_target(...small, [data]),
            glow: gpu.create_target(...small, [soft]),
            haze: gpu.create_target(...small, [data]),
            light: multipass ? gpu.create_view(scene, 0) : null,
            masks: tiles.create_masks(width, height),
            paint: gpu.create_target(width, height, [soft]),
            scene,
        };
    }

    private create_shard_layout(): WebGLVertexArrayObject {
        const { gl } = this.gpu;
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.shard_places);
        gl.bufferData(gl.ARRAY_BUFFER, SHARD_TOTAL * PIECE_FLOATS * 4, gl.DYNAMIC_DRAW);

        for (const slot of [0, 1, 2]) {
            gl.enableVertexAttribArray(slot);
            gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, PIECE_FLOATS * 4, slot * 16);
            gl.vertexAttribDivisor(slot, 1);
        }

        return array;
    }

    private create_wave(share: number): Target {
        assert(share > 0, 'the share of the cells is not positive');
        assert(share <= 1, 'the share of the cells is greater than 1');

        const { gpu } = this;
        const [width, height] = POND.cells;
        const layer = { format: gpu.gl.RGBA16F, smooth: true };

        return gpu.create_target(width * share, height * share, [layer]);
    }

    private draw_bits(screen: Screen, frame: PictureFrame): void {
        assert(screen.density > 0, 'the pixel density is not positive');
        assert(frame.kit.sparks_total >= 0, 'the number of sparks is negative');

        const { density } = screen;
        const { kit, look, sparks, world } = frame;
        const values = { ...look_uniforms(look), u_lamp: world.lamp, u_size: GRAIN_SIZE * density };

        if (!world.glass.whole) {
            const { gl } = this.gpu;
            const places = world.glass.pieces.pack(world.stones.shining);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.shard_places);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, places);
            this.draw_shards(screen, frame, false);
            this.draw_shards(screen, frame, true);
            const dust = { ...values, u_clock: world.glass.clock, u_size: DUST_SIZE * density };
            this.draw_sparks(screen, this.programs.dust, dust, DUST_TOTAL);
        }

        if (kit.sparks) {
            const bits = { ...values, ...sparks };

            if (sparks) this.draw_sparks(screen, kit.sparks, bits, kit.sparks_total);
        }
    }

    private draw_bloom(screen: Screen): void {
        assert(screen.bloom.length > 1, 'the bloom has fewer than 2 levels');

        const { gpu, programs } = this;
        let source = screen.paint;

        for (const target of screen.bloom) {
            gpu.draw_into(target);

            gpu.use(programs.shrink, {
                u_source: at(source.textures, 0),
                u_step: [0.5 / target.width, 0.5 / target.height],
            });

            this.draw_quad();
            source = target;
        }

        gpu.blend(() => {
            for (let level = screen.bloom.length - 2; level >= 0; level -= 1) {
                const smaller = at(screen.bloom, level + 1);
                gpu.draw_into(at(screen.bloom, level));

                gpu.use(programs.grow, {
                    u_source: at(smaller.textures, 0),
                    u_step: [0.5 / smaller.width, 0.5 / smaller.height],
                });

                this.draw_quad();
            }
        });
    }

    private draw_bounces(screen: Screen, kit: KitPrograms, values: Uniforms): void {
        assert(screen.scene.textures.length === 2, 'the scene target does not have 2 textures');
        assert(kit.scene.slots.length > 0, 'the scene program has no uniforms');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');

        const { gpu, tiles } = this;
        const { bounce } = kit;
        const { light } = screen;

        if (!bounce) return;
        if (!light) return;

        gpu.blend(() => {
            gpu.draw_into(light);

            for (const kind of BOUNCE_KINDS) tiles.draw(bounce, { ...values, u_kind: kind });
        });
    }

    private draw_drops(screen: Screen, { look, world }: PictureFrame): void {
        assert(screen.scene.textures.length === 2, 'the scene target does not have 2 textures');
        assert(look.basis.length === 9, 'the basis does not have 9 elements');
        assert(world.lamp >= 0, 'the light level of the lamp is negative');

        if (world.drops.count === 0) return;

        const { gl } = this.gpu;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.drop_places);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, world.drops.pack());
        this.gpu.draw_into(screen.paint);

        this.gpu.use(this.programs.drop, {
            ...look_uniforms(look),
            u_lamp: world.lamp,
            u_reach: at(screen.scene.textures, 1),
            u_span: [screen.scene.width, screen.scene.height],
        });

        gl.bindVertexArray(this.drop_layout);
        gl.drawArrays(gl.POINTS, 0, world.drops.count);
    }

    private draw_edges(screen: Screen, { scene }: KitPrograms, values: Uniforms): void {
        assert(screen.paint.width === screen.scene.width, 'the paint and scene widths differ');
        assert(scene.slots.length > 0, 'the scene program has no uniforms');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');

        const { gpu, programs, tiles } = this;
        const { fxaa, open } = programs;
        gpu.draw_into(screen.paint);

        if (fxaa) {
            gpu.blend(() => tiles.draw(fxaa, { ...values, u_kind: TILE_KINDS.edged }));
        } else {
            tiles.draw(open, { ...values, u_kind: TILE_KINDS.stirred });
            tiles.draw(scene, { ...values, u_kind: TILE_KINDS.full });
        }
    }

    private draw_fog({ fog, haze, paint, scene }: Screen): void {
        assert(scene.textures.length === 2, 'the scene target does not have 2 textures');
        assert(fog.width === haze.width, 'the fog and haze widths differ');
        assert(fog.height === haze.height, 'the fog and haze heights differ');
        assert(paint.width === scene.width, 'the paint and scene widths differ');

        const { gpu, programs } = this;
        gpu.draw_into(haze);
        gpu.use(programs.settle, { u_fog: at(fog.textures, 0) });
        this.draw_quad();
        gpu.draw_into(paint);

        gpu.use(programs.air, {
            u_fog: at(haze.textures, 0),
            u_light: at(scene.textures, 0),
            u_reach: at(scene.textures, 1),
        });

        this.draw_quad();
    }

    private draw_quad(): void {
        const { gl } = this.gpu;
        gl.bindVertexArray(this.plain);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    private draw_scene(screen: Screen, { kit, look, uniforms, world }: PictureFrame): void {
        assert(screen.scene.textures.length === 2, 'the scene target does not have 2 textures');
        assert(kit.scene.slots.length > 0, 'the scene program has no uniforms');
        assert(look.basis.length === 9, 'the basis does not have 9 elements');
        assert(Object.keys(uniforms).length > 0, 'the uniforms have no values');
        assert(world.lamp >= 0, 'the light level of the lamp is negative');

        const { gpu, programs, tiles } = this;
        const haze = at(screen.haze.textures, 0);
        const light = at(screen.scene.textures, 0);
        const reach = at(screen.scene.textures, 1);

        const values = {
            ...look_uniforms(look),
            ...this.wake_uniforms(world.pond),
            ...uniforms,
            u_damp: world.glass.soak.damp,
            u_first: 0,
            u_footprint: 2 * look.frame[1] / screen.scene.height,
            u_glass: world.glass.whole ? 1 : 0,
            u_lamp: world.lamp,
            u_noise: this.noise,
            u_pixel: [2 / screen.scene.width, 2 / screen.scene.height],
            u_pond: POND.span,
            u_sunk: world.glass.sunk,
            u_surge: world.pond.surge + 0.03,
            u_time: world.time,
            u_wave: at(this.wave.textures, 0),
            u_widest: BLUR_WIDEST * screen.density,
        };

        const shared = { ...values, u_fog: haze, u_glow: at(screen.glow.textures, 0) };
        const fine = { ...shared, u_light: light, u_reach: reach, u_samples: EDGE_SAMPLES };
        const plain = { ...shared, u_light: haze, u_reach: haze, u_samples: 1 };
        const { bare, full, near, open } = TILE_KINDS;
        tiles.sort(values);

        if (kit.glow) {
            gpu.draw_into(screen.glow);
            gpu.use(kit.glow, values);
            this.draw_quad();
        }

        gpu.write_depth(() => {
            gpu.draw_into(screen.scene);
            tiles.draw(programs.open, { ...plain, u_kind: kit.bounce ? bare : open });
            tiles.draw(kit.scene, { ...plain, u_kind: kit.bounce ? near : full });
        });

        this.draw_bounces(screen, kit, fine);
        gpu.draw_into(screen.fog);
        gpu.use(kit.fog, { ...values, u_reach: reach });
        this.draw_quad();
        this.draw_fog(screen);
        this.draw_edges(screen, kit, fine);
    }

    private draw_shards(screen: Screen, { look, world }: PictureFrame, flip: boolean): void {
        assert(!world.glass.whole, 'the glass is not broken');
        assert(look.basis.length === 9, 'the basis does not have 9 elements');
        assert(screen.scene.textures.length === 2, 'the scene target does not have 2 textures');

        const { gl } = this.gpu;
        this.gpu.draw_into(screen.paint);

        this.gpu.use(this.programs.shard, {
            ...look_uniforms(look),
            u_flip: flip ? 1 : 0,
            u_lamp: world.lamp,
            u_reach: at(screen.scene.textures, 1),
            u_seeds: world.glass.pieces.seeds,
            u_size: [screen.scene.width, screen.scene.height],
        });

        gl.bindVertexArray(this.shard_layout);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, SHARD_VERTICES, SHARD_TOTAL);
    }

    private draw_sparks(screen: Screen, program: Program, values: Uniforms, total: number): void {
        assert(screen.scene.textures.length === 2, 'the scene target does not have 2 textures');
        assert(program.slots.length > 0, 'the program has no uniforms');
        assert(Object.keys(values).length > 0, 'the uniforms have no values');
        assert(total > 0, 'the number of sparks is not positive');

        const { gl } = this.gpu;
        this.gpu.draw_into(screen.paint);

        this.gpu.use(program, {
            ...values,
            u_reach: at(screen.scene.textures, 1),
            u_span: [screen.scene.width, screen.scene.height],
        });

        gl.bindVertexArray(this.plain);
        gl.drawArrays(gl.POINTS, 0, total);
    }

    private draw_wakes(pond: Pond): void {
        assert(pond.wakes.length <= WAKE_MEASURES.wake_total, 'the number of wakes is too large');

        if (pond.wakes.length === 0) return;

        const { gpu, programs } = this;
        const { gl } = gpu;
        const { wake_columns } = WAKE_MEASURES;
        gl.bindTexture(gl.TEXTURE_2D, this.profiles);

        for (const [index, { profile }] of pond.wakes.entries()) {
            gl.texSubImage2D(
                gl.TEXTURE_2D,
                0,
                0,
                index,
                wake_columns,
                1,
                gl.RG,
                gl.FLOAT,
                profile,
            );
        }

        gpu.blend(() => {
            gpu.use(programs.wake, { ...this.wake_uniforms(pond), u_pond: POND.span });
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pond.wakes.length);
        });
    }

    private draw_waves(pond: Pond): void {
        assert(pond.count >= 0, 'the number of rings is negative');

        const { gpu, plain, programs, table, wave } = this;
        const { gl } = gpu;
        const [places, looks] = pond.pack();
        gpu.draw_into(wave);
        gpu.use(programs.lull, { u_lulls: pond.lulls, u_pond: POND.span });
        this.draw_quad();
        gl.bindVertexArray(plain);

        if (pond.count > 0) {
            gpu.blend(() => {
                gpu.use(programs.ring, {
                    u_looks: looks,
                    u_places: places,
                    u_pond: POND.span,
                    u_table: table,
                });

                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pond.count);
            });
        }

        this.draw_wakes(pond);
    }

    private drop_screen(screen: Screen): void {
        assert(screen.bloom.length > 1, 'the bloom has fewer than 2 levels');

        const { gpu } = this;
        const { bloom, fog, glow, haze, light, masks, paint, scene } = screen;

        if (light) gpu.drop_view(light);

        for (const target of [fog, glow, haze, masks, paint, scene, ...bloom]) {
            gpu.drop_target(target);
        }
    }

    private wake_uniforms(pond: Pond): Uniforms {
        assert(pond.opened <= pond.wakes.length, 'the number of open wakes exceeds the total');

        const [heads, homes] = pond.pack_wakes();

        return {
            u_heads: heads,
            u_homes: homes,
            u_open_count: pond.opened,
            u_profiles: this.profiles,
        };
    }

    public draw(frame: PictureFrame): void {
        assert(frame.grain >= 0, 'the grain time is negative');
        assert(this.screen !== null, 'the screen is null');

        const { gpu, programs, screen, tiles } = this;
        this.draw_waves(frame.world.pond);
        this.draw_scene(screen, frame);
        gpu.cover(() => this.draw_drops(screen, frame));
        gpu.blend(() => this.draw_bits(screen, frame));
        this.draw_bloom(screen);
        gpu.draw_into(null);

        tiles.draw(programs.finish, {
            u_bloom: at(at(screen.bloom, 0).textures, 0),
            u_broken: frame.world.glass.whole ? 0 : 1,
            u_density: screen.density,
            u_fade: frame.fade,
            u_own: 1 - BLOOM_SHARE * (screen.bloom.length - BLOOM_LEVELS),
            u_picture: at(screen.paint.textures, 0),
            u_pixel: [2 / screen.scene.width, 2 / screen.scene.height],
            u_time: frame.grain,
            u_widest: BLUR_WIDEST * screen.density,
        });
    }

    public resize(width: number, height: number, density: number): void {
        assert(Math.min(width, height) > 0, 'the picture size is not positive');
        assert(density > 0, 'the pixel density is not positive');

        this.screen = this.screens.take(
            `${width} ${height} ${density}`,
            () => this.create_screen(width, height, density),
        );

        this.tiles.cover(this.screen.masks);
    }
}
