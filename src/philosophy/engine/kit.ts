import { assert } from '@/assert';
import { BOUND_TOTAL } from './bounds';
import { MEASURES } from './measures';
import { POND_MEASURES } from './pond';
import air_fragment from './shaders/air.frag.glsl?raw';
import bits from './shaders/bits.glsl?raw';
import blur from './shaders/blur.glsl?raw';
import bounce_fragment from './shaders/bounce.frag.glsl?raw';
import crest_fragment from './shaders/crest.frag.glsl?raw';
import drop_fragment from './shaders/drop.frag.glsl?raw';
import drop_vertex from './shaders/drop.vert.glsl?raw';
import dust_fragment from './shaders/dust.frag.glsl?raw';
import dust_vertex from './shaders/dust.vert.glsl?raw';
import face from './shaders/face.glsl?raw';
import finish_fragment from './shaders/finish.frag.glsl?raw';
import finish_vertex from './shaders/finish.vert.glsl?raw';
import first_fragment from './shaders/first.frag.glsl?raw';
import fog_fragment from './shaders/fog.frag.glsl?raw';
import fxaa_fragment from './shaders/fxaa.frag.glsl?raw';
import glass from './shaders/glass.glsl?raw';
import glow_fragment from './shaders/glow.frag.glsl?raw';
import grow_fragment from './shaders/grow.frag.glsl?raw';
import haze from './shaders/haze.glsl?raw';
import hits from './shaders/hits.glsl?raw';
import crowd_past from './shaders/hooks/crowd_past.glsl?raw';
import hit_props from './shaders/hooks/hit_props.glsl?raw';
import key_past from './shaders/hooks/key_past.glsl?raw';
import lamp_past from './shaders/hooks/lamp_past.glsl?raw';
import prop_air from './shaders/hooks/prop_air.glsl?raw';
import prop_beams from './shaders/hooks/prop_beams.glsl?raw';
import prop_bounce from './shaders/hooks/prop_bounce.glsl?raw';
import prop_glow from './shaders/hooks/prop_glow.glsl?raw';
import prop_skin from './shaders/hooks/prop_skin.glsl?raw';
import stone_wear from './shaders/hooks/stone_wear.glsl?raw';
import wall_damp from './shaders/hooks/wall_damp.glsl?raw';
import lamp from './shaders/lamp.glsl?raw';
import lens from './shaders/lens.glsl?raw';
import light from './shaders/light.glsl?raw';
import look from './shaders/look.glsl?raw';
import lull_fragment from './shaders/lull.frag.glsl?raw';
import mirror from './shaders/mirror.glsl?raw';
import noise from './shaders/noise.glsl?raw';
import noise_linear from './shaders/noise_linear.glsl?raw';
import open_fragment from './shaders/open.frag.glsl?raw';
import quad_vertex from './shaders/quad.vert.glsl?raw';
import reach from './shaders/reach.glsl?raw';
import ring_fragment from './shaders/ring.frag.glsl?raw';
import ring_vertex from './shaders/ring.vert.glsl?raw';
import scene_fragment from './shaders/scene.frag.glsl?raw';
import settle_fragment from './shaders/settle.frag.glsl?raw';
import shard_fragment from './shaders/shard.frag.glsl?raw';
import shard_vertex from './shaders/shard.vert.glsl?raw';
import shell from './shaders/shell.glsl?raw';
import shore from './shaders/shore.glsl?raw';
import shrink_fragment from './shaders/shrink.frag.glsl?raw';
import single from './shaders/single.glsl?raw';
import sky from './shaders/sky.glsl?raw';
import slabs from './shaders/slabs.glsl?raw';
import sort_fragment from './shaders/sort.frag.glsl?raw';
import sort_vertex from './shaders/sort.vert.glsl?raw';
import supersample from './shaders/supersample.glsl?raw';
import surface from './shaders/surface.glsl?raw';
import tile_vertex from './shaders/tile.vert.glsl?raw';
import tone from './shaders/tone.glsl?raw';
import trace from './shaders/trace.glsl?raw';
import turn from './shaders/turn.glsl?raw';
import version from './shaders/version.glsl?raw';
import wake from './shaders/wake.glsl?raw';
import wake_fragment from './shaders/wake.frag.glsl?raw';
import wake_vertex from './shaders/wake.vert.glsl?raw';
import water from './shaders/water.glsl?raw';
import world_parts from './shaders/world.glsl?raw';
import { TILE_KINDS, TILE_MEASURES } from './tiles';
import { WAKE_MEASURES } from './wakes';
import type { ProgramSource } from './gpu';

const HOOKS_AIR = Object.freeze({ prop_air, prop_glow });
const HOOKS_LIGHT = Object.freeze({ lamp_past });

const HOOKS_PROPS = Object.freeze({
    crowd_past,
    hit_props,
    key_past,
    prop_beams,
    prop_bounce,
    prop_skin,
    stone_wear,
    wall_damp,
});

type Constant = boolean | number | readonly number[];

export type Constants = Readonly<Record<string, Constant>>;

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
    readonly bounce: ProgramSource | null;
    readonly fog: ProgramSource;
    readonly glow: ProgramSource | null;
    readonly scene: ProgramSource;
}

export const KIT_PLAIN: Kit = Object.freeze({});

function declare_constant([name, value]: readonly [string, Constant]): string {
    assert(name.length > 0, 'the constant name is empty');
    assert(value !== undefined, 'the value of the constant is undefined');

    if (typeof value === 'boolean') return `const bool ${name} = ${value};`;

    if (typeof value !== 'number') {
        const parts = value.map((part) => part.toFixed(4)).join(', ');

        return `const vec${value.length} ${name} = vec${value.length}(${parts});`;
    }

    if (name.endsWith('_total')) return `const int ${name} = ${value};`;

    return `const float ${name} = ${value.toFixed(4)};`;
}

export function declare_constants(constants: Constants): string {
    assert(!Array.isArray(constants), 'the constants are an array and not an object');

    return Object.entries(constants).map(declare_constant).join('\n');
}

function declare_kinds(): string {
    const kinds = Object.entries(TILE_KINDS);
    const values = new Set(kinds.map(([, value]) => value));
    assert(kinds.length > 0, 'the list of tile kinds is empty');
    assert(values.size === kinds.length, 'two tile kinds have the same value');

    return kinds.map(([name, value]) => `const int kind_${name} = ${value};`).join('\n');
}

function fill_hooks(source: string, hooks: Readonly<Record<string, string>>): string {
    assert(!source.includes('#version'), 'the shader part already has a version');
    assert(Object.keys(hooks).length > 0, 'the list of hooks is empty');

    const missing = Object.entries(hooks).filter(([name]) => !source.includes(` ${name}(`));

    return join_parts(source, ...missing.map(([, hook]) => hook));
}

function join_parts(...parts: readonly string[]): string {
    assert(parts.length > 0, 'the list of shader parts is empty');

    return parts.filter((part) => part.length > 0).join('\n');
}

function join_rays(common: string, pass: Constants): string {
    assert(common.length > 0, 'the common shader source is empty');
    assert(Object.keys(pass).length > 0, 'the pass has no constants');

    return join_parts(
        common,
        declare_constants(pass),
        bits,
        slabs,
        sky,
        shell,
        wake,
        water,
        trace,
        glass,
        reach,
    );
}

export function create_kit_sources(kit: Kit, multipass: boolean): KitSources {
    assert(!kit.sparks || kit.sparks.total > 0, 'the number of sparks is not positive');
    assert(typeof multipass === 'boolean', 'the multipass flag is not a boolean');

    const measures = declare_constants({ ...MEASURES, ...WAKE_MEASURES, ...kit.constants });
    const shadows = fill_hooks(kit.light ?? '', HOOKS_LIGHT);

    const common = join_parts(
        version,
        measures,
        light,
        lens,
        multipass ? noise_linear : noise,
        turn,
        world_parts,
        shadows,
        lamp,
    );

    const kinds = declare_kinds();
    const tiles = declare_constants(TILE_MEASURES);
    const quad = join_parts(version, quad_vertex);
    const tile = join_parts(version, measures, tiles, bits, kinds, tile_vertex);
    const air_hooks = fill_hooks(kit.air ?? '', HOOKS_AIR);
    const scene_hooks = fill_hooks(kit.props ?? '', HOOKS_PROPS);
    const solids = join_parts(mirror, scene_hooks, surface, hits);
    const fog = join_parts(common, air_hooks, reach, fog_fragment);
    const glow = join_parts(common, air_hooks, glow_fragment);
    const rays_first = join_rays(common, { multipass, ray_second: false });
    const rays_second = join_rays(common, { multipass, ray_second: true });
    const bounce = join_parts(rays_second, solids, face, kinds, bounce_fragment);

    const scene = multipass
        ? join_parts(rays_first, blur, tone, look, single, solids, face, first_fragment)
        : join_parts(rays_first, blur, tone, haze, look, supersample, solids, scene_fragment);

    return {
        bounce: multipass ? { fragment: bounce, vertex: tile } : null,
        fog: { fragment: fog, vertex: quad },
        glow: kit.air ? { fragment: glow, vertex: quad } : null,
        scene: { fragment: scene, vertex: tile },
    };
}

export function create_sparks_source(sparks: Sparks, constants: Constants): ProgramSource {
    assert(!sparks.fragment.includes('#version'), 'the fragment shader already has a version');
    assert(!Array.isArray(constants), 'the constants are an array and not an object');

    const { fragment, vertex } = sparks;
    const measures = declare_constants({ ...MEASURES, ...constants });

    return {
        fragment: join_parts(version, light, reach, fragment),
        vertex: join_parts(version, measures, light, lens, vertex),
    };
}

export function create_shared_sources(multipass: boolean) {
    assert(typeof multipass === 'boolean', 'the multipass flag is not a boolean');

    const quad = join_parts(version, quad_vertex);
    const measures = declare_constants({ ...MEASURES, ...WAKE_MEASURES });
    const tiles = declare_constants({ ...TILE_MEASURES, bound_total: BOUND_TOTAL });
    const tile = join_parts(version, measures, tiles, bits, declare_kinds(), tile_vertex);
    const waves = declare_constants(POND_MEASURES);
    const swell = multipass ? noise_linear : noise;
    const world = join_parts(measures, light, lens, swell, turn, world_parts);
    const samples = multipass ? join_parts(look, single) : join_parts(haze, look, supersample);
    const fxaa = { fragment: join_parts(version, tone, fxaa_fragment), vertex: tile };

    return Object.freeze({
        air: { fragment: join_parts(version, haze, reach, air_fragment), vertex: quad },
        crest: { fragment: join_parts(version, crest_fragment), vertex: quad },
        drop: {
            fragment: join_parts(version, measures, light, lens, sky, reach, drop_fragment),
            vertex: join_parts(version, lens, drop_vertex),
        },
        dust: create_sparks_source({ fragment: dust_fragment, total: 0, vertex: dust_vertex }, {}),
        finish: {
            fragment: join_parts(version, finish_fragment),
            vertex: join_parts(version, measures, tiles, bits, finish_vertex),
        },
        fxaa: multipass ? fxaa : null,
        grow: { fragment: join_parts(version, grow_fragment), vertex: quad },
        lull: { fragment: join_parts(version, waves, shore, lull_fragment), vertex: quad },
        open: {
            fragment: join_parts(
                version,
                world,
                bits,
                sky,
                shell,
                wake,
                water,
                glass,
                blur,
                tone,
                reach,
                samples,
                mirror,
                open_fragment,
            ),
            vertex: tile,
        },
        ring: {
            fragment: join_parts(version, waves, shore, ring_fragment),
            vertex: join_parts(version, waves, ring_vertex),
        },
        settle: { fragment: join_parts(version, settle_fragment), vertex: quad },
        shard: {
            fragment: join_parts(version, measures, light, sky, shell, turn, reach, shard_fragment),
            vertex: join_parts(version, measures, lens, turn, shard_vertex),
        },
        shrink: { fragment: join_parts(version, shrink_fragment), vertex: quad },
        sort: {
            fragment: join_parts(version, world, tiles, bits, slabs, sort_fragment),
            vertex: join_parts(version, sort_vertex),
        },
        wake: {
            fragment: join_parts(version, waves, wake, shore, wake_fragment),
            vertex: join_parts(version, waves, wake, wake_vertex),
        },
    });
}

export type SharedName = keyof ReturnType<typeof create_shared_sources>;
