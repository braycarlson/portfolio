import { assert } from '@/utils/assert';
import { BOUND_TOTAL } from './bounds';
import { MEASURES } from './measures';
import { POND_MEASURES } from './pond';
import air_fragment from './shaders/air.frag.glsl?raw';
import bits from './shaders/bits.glsl?raw';
import blur from './shaders/blur.glsl?raw';
import crest_fragment from './shaders/crest.frag.glsl?raw';
import drop_fragment from './shaders/drop.frag.glsl?raw';
import drop_vertex from './shaders/drop.vert.glsl?raw';
import dust_fragment from './shaders/dust.frag.glsl?raw';
import dust_vertex from './shaders/dust.vert.glsl?raw';
import finish_fragment from './shaders/finish.frag.glsl?raw';
import finish_vertex from './shaders/finish.vert.glsl?raw';
import fog_fragment from './shaders/fog.frag.glsl?raw';
import glass from './shaders/glass.glsl?raw';
import glow_fragment from './shaders/glow.frag.glsl?raw';
import grow_fragment from './shaders/grow.frag.glsl?raw';
import haze from './shaders/haze.glsl?raw';
import lamp from './shaders/lamp.glsl?raw';
import lens from './shaders/lens.glsl?raw';
import light from './shaders/light.glsl?raw';
import look from './shaders/look.glsl?raw';
import lull_fragment from './shaders/lull.frag.glsl?raw';
import mirror from './shaders/mirror.glsl?raw';
import noise from './shaders/noise.glsl?raw';
import open_fragment from './shaders/open.frag.glsl?raw';
import quad_vertex from './shaders/quad.vert.glsl?raw';
import ring_fragment from './shaders/ring.frag.glsl?raw';
import ring_vertex from './shaders/ring.vert.glsl?raw';
import scene_fragment from './shaders/scene.frag.glsl?raw';
import settle_fragment from './shaders/settle.frag.glsl?raw';
import shard_fragment from './shaders/shard.frag.glsl?raw';
import shard_vertex from './shaders/shard.vert.glsl?raw';
import shell from './shaders/shell.glsl?raw';
import shore from './shaders/shore.glsl?raw';
import shrink_fragment from './shaders/shrink.frag.glsl?raw';
import sky from './shaders/sky.glsl?raw';
import slabs from './shaders/slabs.glsl?raw';
import sort_fragment from './shaders/sort.frag.glsl?raw';
import sort_vertex from './shaders/sort.vert.glsl?raw';
import surface from './shaders/surface.glsl?raw';
import tile_vertex from './shaders/tile.vert.glsl?raw';
import tone from './shaders/tone.glsl?raw';
import trace from './shaders/trace.glsl?raw';
import turn from './shaders/turn.glsl?raw';
import wake from './shaders/wake.glsl?raw';
import wake_fragment from './shaders/wake.frag.glsl?raw';
import wake_vertex from './shaders/wake.vert.glsl?raw';
import water from './shaders/water.glsl?raw';
import world_parts from './shaders/world.glsl?raw';
import { TILE_MEASURES } from './tiles';
import { WAKE_MEASURES } from './wakes';
import type { ProgramSource } from './gpu';

const VERSION = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp usampler2D;
`;

const HOOKS_AIR = Object.freeze({
    prop_air: `vec3 prop_air(vec3 ray, float limit, float jitter) {
    return vec3(0.0);
}
`,
    prop_glow: `vec3 prop_glow(vec3 from, vec3 ray, float limit) {
    return vec3(0.0);
}
`,
});

const HOOKS_LIGHT = Object.freeze({
    lamp_past: `float lamp_past(vec3 spot, vec3 to, float source) {
    return 1.0;
}
`,
});

const HOOKS_PROPS = Object.freeze({
    crowd_past: `float crowd_past(vec3 spot) {
    return 1.0;
}
`,
    hit_props: `void hit_props(vec3 from, vec3 ray, uint seen, inout Hit hit) {}
`,
    key_past: `float key_past(vec3 spot, int kind) {
    return 1.0;
}
`,
    prop_beams: `vec2 prop_beams(vec3 from, vec3 ray, float limit, vec3 spot, vec3 normal) {
    return vec2(0.0);
}
`,
    prop_skin: `void prop_skin(Hit hit, float footprint, inout Skin skin) {}
`,
    stone_wear: `float stone_wear(Hit hit, float footprint) {
    return 0.0;
}
`,
    wall_damp: `float wall_damp(int index) {
    return 0.0;
}
`,
});

export type Constants = Readonly<Record<string, number | readonly number[]>>;

export interface Kit {
    readonly air?: string;
    readonly constants?: Constants;
    readonly light?: string;
    readonly props?: string;
    readonly sparks?: Sparks;
}

export interface Sparks {
    readonly fragment: string;
    readonly total: number;
    readonly vertex: string;
}

export interface KitSources {
    readonly fog: ProgramSource;
    readonly glow: ProgramSource | null;
    readonly scene: ProgramSource;
}

export const KIT_PLAIN: Kit = Object.freeze({});

function declare_constant([name, value]: readonly [string, number | readonly number[]]): string {
    assert(name.length > 0, 'a constant has a name');
    assert(value !== undefined, 'a constant has a value');

    if (typeof value !== 'number') {
        const parts = value.map((part) => part.toFixed(4)).join(', ');

        return `const vec${value.length} ${name} = vec${value.length}(${parts});`;
    }

    if (name.endsWith('_total')) return `const int ${name} = ${value};`;

    return `const float ${name} = ${value.toFixed(4)};`;
}

export function declare_constants(constants: Constants): string {
    assert(!Array.isArray(constants), 'constants are declared by name');

    return Object.entries(constants).map(declare_constant).join('\n');
}

function fill_hooks(source: string, hooks: Readonly<Record<string, string>>): string {
    assert(!source.includes('#version'), 'a part of a shader does not carry a version');
    assert(Object.keys(hooks).length > 0, 'there are no hooks to fill');

    const missing = Object.entries(hooks).filter(([name]) => !source.includes(` ${name}(`));

    return join_parts(source, ...missing.map(([, hook]) => hook));
}

function join_parts(...parts: readonly string[]): string {
    assert(parts.length > 0, 'there are no parts to join');

    return parts.filter((part) => part.length > 0).join('\n');
}

export function create_kit_sources(kit: Kit): KitSources {
    assert(!kit.sparks || kit.sparks.total > 0, 'sparks without a single one draw nothing');

    const measures = declare_constants({ ...MEASURES, ...WAKE_MEASURES, ...kit.constants });
    const shadows = fill_hooks(kit.light ?? '', HOOKS_LIGHT);

    const common = join_parts(
        VERSION,
        measures,
        light,
        lens,
        noise,
        turn,
        world_parts,
        shadows,
        lamp,
    );

    const tiles = declare_constants(TILE_MEASURES);
    const vertex = join_parts(VERSION, quad_vertex);
    const air_hooks = fill_hooks(kit.air ?? '', HOOKS_AIR);
    const scene_hooks = fill_hooks(kit.props ?? '', HOOKS_PROPS);

    return {
        fog: { fragment: join_parts(common, air_hooks, fog_fragment), vertex },
        glow: kit.air ? { fragment: join_parts(common, air_hooks, glow_fragment), vertex } : null,
        scene: {
            fragment: join_parts(
                common,
                bits,
                slabs,
                sky,
                shell,
                wake,
                water,
                trace,
                glass,
                blur,
                tone,
                haze,
                look,
                mirror,
                scene_hooks,
                surface,
                scene_fragment,
            ),
            vertex: join_parts(VERSION, measures, tiles, bits, tile_vertex),
        },
    };
}

export function create_sparks_source(sparks: Sparks, constants: Constants): ProgramSource {
    assert(!sparks.fragment.includes('#version'), 'a part of a shader carries no version');
    assert(!Array.isArray(constants), 'constants are declared by name');

    const { fragment, vertex } = sparks;
    const measures = declare_constants({ ...MEASURES, ...constants });

    return {
        fragment: join_parts(VERSION, light, fragment),
        vertex: join_parts(VERSION, measures, light, lens, vertex),
    };
}

export function create_shared_sources() {
    const quad = join_parts(VERSION, quad_vertex);
    const measures = declare_constants({ ...MEASURES, ...WAKE_MEASURES });
    const tiles = declare_constants({ ...TILE_MEASURES, bound_total: BOUND_TOTAL });
    const waves = declare_constants(POND_MEASURES);
    const world = join_parts(measures, light, lens, noise, turn, world_parts);

    return Object.freeze({
        air: { fragment: join_parts(VERSION, haze, air_fragment), vertex: quad },
        crest: { fragment: join_parts(VERSION, tiles, crest_fragment), vertex: quad },
        drop: {
            fragment: join_parts(VERSION, measures, light, lens, sky, drop_fragment),
            vertex: join_parts(VERSION, lens, drop_vertex),
        },
        dust: create_sparks_source({ fragment: dust_fragment, total: 0, vertex: dust_vertex }, {}),
        finish: {
            fragment: join_parts(VERSION, finish_fragment),
            vertex: join_parts(VERSION, measures, tiles, bits, finish_vertex),
        },
        grow: { fragment: join_parts(VERSION, grow_fragment), vertex: quad },
        lull: { fragment: join_parts(VERSION, waves, shore, lull_fragment), vertex: quad },
        open: {
            fragment: join_parts(
                VERSION,
                world,
                bits,
                sky,
                shell,
                wake,
                water,
                glass,
                blur,
                tone,
                haze,
                look,
                mirror,
                open_fragment,
            ),
            vertex: join_parts(VERSION, measures, tiles, bits, tile_vertex),
        },
        ring: {
            fragment: join_parts(VERSION, waves, shore, ring_fragment),
            vertex: join_parts(VERSION, waves, ring_vertex),
        },
        settle: { fragment: join_parts(VERSION, settle_fragment), vertex: quad },
        shard: {
            fragment: join_parts(VERSION, measures, light, sky, shell, turn, shard_fragment),
            vertex: join_parts(VERSION, measures, lens, turn, shard_vertex),
        },
        shrink: { fragment: join_parts(VERSION, shrink_fragment), vertex: quad },
        sort: {
            fragment: join_parts(VERSION, world, tiles, bits, slabs, sort_fragment),
            vertex: join_parts(VERSION, sort_vertex),
        },
        wake: {
            fragment: join_parts(VERSION, waves, wake, shore, wake_fragment),
            vertex: join_parts(VERSION, waves, wake, wake_vertex),
        },
    });
}

export type SharedName = keyof ReturnType<typeof create_shared_sources>;
