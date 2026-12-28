import { assert } from '@/assert';
import type { Gpu, Program } from './gpu';
import body_fragment from './shaders/body.frag.glsl?raw';
import body_vertex from './shaders/body.vert.glsl?raw';
import calm from './shaders/calm.frag.glsl?raw';
import compose from './shaders/compose.frag.glsl?raw';
import drift from './shaders/drift.frag.glsl?raw';
import floor from './shaders/floor.glsl?raw';
import flow from './shaders/flow.frag.glsl?raw';
import fog from './shaders/fog.frag.glsl?raw';
import glow from './shaders/glow.frag.glsl?raw';
import gobo from './shaders/gobo.frag.glsl?raw';
import grade from './shaders/grade.frag.glsl?raw';
import haze from './shaders/haze.frag.glsl?raw';
import header from './shaders/header.glsl?raw';
import lamp from './shaders/lamp.glsl?raw';
import mist from './shaders/mist.frag.glsl?raw';
import noise from './shaders/noise.glsl?raw';
import paint_fragment from './shaders/paint.frag.glsl?raw';
import paint_vertex from './shaders/paint.vert.glsl?raw';
import pane from './shaders/pane.vert.glsl?raw';
import pose from './shaders/pose.glsl?raw';
import ribbon_fragment from './shaders/ribbon.frag.glsl?raw';
import ribbon_vertex from './shaders/ribbon.vert.glsl?raw';
import shrink from './shaders/shrink.frag.glsl?raw';

const LINK_WAIT_MS = 12;
const LINK_WAITS_MAX = 5000;

const SOURCES = Object.freeze({
    body: Object.freeze([pose + body_vertex, body_fragment] as const),
    calm: Object.freeze([pane, calm] as const),
    compose: Object.freeze([pane, floor + compose] as const),
    drift: Object.freeze([pane, drift] as const),
    fill: Object.freeze([pane, body_fragment] as const),
    flow: Object.freeze([pane, noise + flow] as const),
    fog: Object.freeze([pane, fog] as const),
    glow: Object.freeze([pane, glow] as const),
    gobo: Object.freeze([pane, gobo] as const),
    grade: Object.freeze([pane, grade] as const),
    haze: Object.freeze([pane, floor + lamp + haze] as const),
    mist: Object.freeze([pane, noise + mist] as const),
    paint: Object.freeze([pose + paint_vertex, paint_fragment] as const),
    ribbon: Object.freeze([lamp + ribbon_vertex, ribbon_fragment] as const),
    shrink: Object.freeze([pane, shrink] as const),
});

export type ProgramName = keyof typeof SOURCES;
export type Programs = Readonly<Record<ProgramName, Program>>;

export async function link_programs(gpu: Gpu): Promise<Programs> {
    assert(!gpu.gl.isContextLost(), 'the drawing context is lost');

    const links = (Object.keys(SOURCES) as ProgramName[]).map((name) => {
        const [vertex, fragment] = SOURCES[name];

        return { link: gpu.link({ fragment: header + fragment, vertex: header + vertex }), name };
    });

    for (let waited = 0; waited < LINK_WAITS_MAX; waited += 1) {
        if (links.every(({ link }) => gpu.is_linked(link))) break;

        await new Promise((resolve) => { setTimeout(resolve, LINK_WAIT_MS); });
    }

    const programs = links.map(({ link, name }) => [name, gpu.finish(link)] as const);

    return Object.fromEntries(programs) as Record<ProgramName, Program>;
}
