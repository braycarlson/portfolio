import { assert } from '@/assert';
import type { Vector } from '@/philosophy/engine/vector';
import type { AreaName, Moment, Motes, Sprite, Water } from './moment';
import { DUSK } from './moods';
import { compose, type Part } from './parts';
import type { SheetName } from './sheets';

const DEPTHS_MOVING = Object.freeze([-500, 0]);
const DEPTHS_STANDING = Object.freeze([-300, 0, 200]);
const HERE: Vector = Object.freeze([0, 0, 0] as const);
const TALL = 450;
const TINT: Vector = Object.freeze([1, 1, 1] as const);

const POND = Object.freeze<Water>({
    back: -200,
    clear: 0.5,
    deep: TINT,
    front: 60,
    shine: 1,
    waves: 1,
});

const SWARM = Object.freeze<Motes>({
    count: 1,
    high: [10, 10, 10],
    low: HERE,
    seed: 1,
    size: 10,
    speed: 1,
    tint: [1, 1, 1, 1],
    twinkle: 1,
});

export function rehearse(area: AreaName): readonly Moment[] {
    assert(area.length > 0, 'the area name is empty');

    const everything: Part = {
        beams: [{ place: HERE, seed: 1, strands: 1, strength: 1, tall: 100, wide: 100 }],
        contacts: [{ place: [0, 0], share: 1, wide: 100 }],
        halos: [{ place: HERE, power: 1, size: 100, tint: TINT }],
        lamps: DEPTHS_MOVING.map((depth) => ({ place: [0, 50, depth], reach: 500, tint: TINT })),
        motes: [SWARM],
        sprites: DEPTHS_MOVING.map((depth) => create_sprite('common', depth)),
        trails: [{ points: [[0, 0], [100, 0]], power: 1, tint: TINT, wide: 10 }],
    };

    const scene = {
        area,
        camera: { focus: HERE, tall: TALL },
        mood: DUSK,
        parts: [everything],
        set: DEPTHS_STANDING.map((depth) => create_sprite(area, depth)),
        time: 0,
    };

    return [compose(scene), compose({ ...scene, water: POND })];
}

function create_sprite(sheet: SheetName, depth: number): Sprite {
    assert(sheet.length > 0, 'the sheet name is empty');
    assert(Number.isFinite(depth), 'the depth of the sprite is not finite');

    return { frame: 0, place: [0, 0, depth], sheet };
}
