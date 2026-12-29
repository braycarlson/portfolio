import { assert } from '@/assert';
import { wait_for_turn } from '@/philosophy/engine/frame';
import type { Gpu, Program } from './gpu';
import type { Queue } from './queue';
import band from './shaders/band.glsl?raw';
import beam_fragment from './shaders/beam.frag.glsl?raw';
import beam_vertex from './shaders/beam.vert.glsl?raw';
import blended from './shaders/blended.glsl?raw';
import contact_fragment from './shaders/contact.frag.glsl?raw';
import contact_vertex from './shaders/contact.vert.glsl?raw';
import crisp from './shaders/crisp.glsl?raw';
import cutout from './shaders/cutout.glsl?raw';
import curtain_fragment from './shaders/curtain.frag.glsl?raw';
import curtain_vertex from './shaders/curtain.vert.glsl?raw';
import develop from './shaders/develop.frag.glsl?raw';
import distance from './shaders/distance.frag.glsl?raw';
import down from './shaders/down.frag.glsl?raw';
import dry from './shaders/dry.glsl?raw';
import ground_fragment from './shaders/ground.frag.glsl?raw';
import ground_vertex from './shaders/ground.vert.glsl?raw';
import half from './shaders/half.frag.glsl?raw';
import halo_fragment from './shaders/halo.frag.glsl?raw';
import halo_vertex from './shaders/halo.vert.glsl?raw';
import header from './shaders/header.glsl?raw';
import lens from './shaders/lens.glsl?raw';
import light from './shaders/light.glsl?raw';
import mirror_fragment from './shaders/mirror.frag.glsl?raw';
import mirror_vertex from './shaders/mirror.vert.glsl?raw';
import motes_fragment from './shaders/motes.frag.glsl?raw';
import motes_vertex from './shaders/motes.vert.glsl?raw';
import pane from './shaders/pane.vert.glsl?raw';
import planes from './shaders/planes.glsl?raw';
import shade_fragment from './shaders/shade.frag.glsl?raw';
import shade_vertex from './shaders/shade.vert.glsl?raw';
import soften from './shaders/soften.frag.glsl?raw';
import sprite_fragment from './shaders/sprite.frag.glsl?raw';
import sprite_vertex from './shaders/sprite.vert.glsl?raw';
import trail_fragment from './shaders/trail.frag.glsl?raw';
import trail_vertex from './shaders/trail.vert.glsl?raw';
import up from './shaders/up.frag.glsl?raw';
import veil from './shaders/veil.frag.glsl?raw';
import water from './shaders/water.glsl?raw';
import whole from './shaders/whole.glsl?raw';

const LINK_WAITS_MAX = 20_000;

const GROUND = crisp + light + water;
const NEARBY = GROUND + planes + band;
const SPRITE = crisp + light;

const SOURCES = Object.freeze({
    beam: Object.freeze([beam_vertex, beam_fragment] as const),
    contact: Object.freeze([contact_vertex, contact_fragment] as const),
    curtain: Object.freeze([curtain_vertex, crisp + light + curtain_fragment] as const),
    develop: Object.freeze([pane, develop] as const),
    distance: Object.freeze([pane, planes + distance] as const),
    down: Object.freeze([pane, down] as const),
    ground: Object.freeze([ground_vertex, GROUND + whole + ground_fragment] as const),
    ground_dry: Object.freeze([ground_vertex, GROUND + dry + ground_fragment] as const),
    ground_near: Object.freeze([ground_vertex, NEARBY + ground_fragment] as const),
    half: Object.freeze([pane, planes + lens + half] as const),
    halo: Object.freeze([halo_vertex, halo_fragment] as const),
    mirror: Object.freeze([mirror_vertex, GROUND + whole + mirror_fragment] as const),
    mirror_near: Object.freeze([mirror_vertex, NEARBY + mirror_fragment] as const),
    motes: Object.freeze([planes + lens + motes_vertex, motes_fragment] as const),
    shade: Object.freeze([shade_vertex, crisp + shade_fragment] as const),
    soften: Object.freeze([pane, soften] as const),
    sprite: Object.freeze([sprite_vertex, SPRITE + blended + sprite_fragment] as const),
    sprite_far: Object.freeze([sprite_vertex, SPRITE + cutout + sprite_fragment] as const),
    trail: Object.freeze([trail_vertex, trail_fragment] as const),
    up: Object.freeze([pane, up] as const),
    veil: Object.freeze([pane, veil] as const),
});

export type ProgramName = keyof typeof SOURCES;
export type Programs = Readonly<Record<ProgramName, Program>>;

export const PROGRAMS = Object.freeze(Object.keys(SOURCES) as ProgramName[]);

export async function link_programs(gpu: Gpu, queue: Queue): Promise<Programs> {
    assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
    assert(queue.rushes, 'the queue is not in rush mode');
    assert(PROGRAMS.length > 0, 'the list of programs is empty');

    const links = PROGRAMS.map((name) => {
        const [vertex, fragment] = SOURCES[name];

        return { link: gpu.link({ fragment: header + fragment, vertex: header + vertex }), name };
    });

    for (let waited = 0; waited < LINK_WAITS_MAX; waited += 1) {
        if (links.every(({ link }) => gpu.is_linked(link))) break;

        await wait_for_turn();
    }

    const programs = await Promise.all(links.map(async ({ link, name }) => (
        [name, await queue.add(() => gpu.finish(link))] as const
    )));

    return Object.fromEntries(programs) as Record<ProgramName, Program>;
}
