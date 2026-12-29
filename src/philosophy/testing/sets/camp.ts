import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import type { Motes, Sprite } from '../engine/moment';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { plant_peaks } from './peaks';
import { build, sort_deep, type Thing } from './plants';

const CLEARING = 470;
const FLAMES = 4;
const FLAME_SECONDS = 0.13;
const FLAME_TINT: Vector = Object.freeze([2.30, 1.18, 0.42] as const);
const HOT = 0.34;
const TENT: Vector = Object.freeze([292, 0, -176] as const);

const THINGS: readonly Thing[] = Object.freeze([
    ['firewood', [176, 0, -196]],
    ['mound', [232, 0, -160]],
    ['mound', [366, 0, -158]],
    ['stone', [396, 0, -120]],
    ['stump', [-160, 0, -150]],
]);

export const FIRE: Vector = Object.freeze([118, 0, -48] as const);

export const CAMP: readonly Sprite[] = Object.freeze(build_camp());

export const SPARKS = Object.freeze<Motes>({
    count: 12,
    drift: [7, 52, 0],
    high: [FIRE[0] + 34, 190, FIRE[2] + 12],
    low: [FIRE[0] - 34, 16, FIRE[2] - 12],
    seed: 71,
    size: 2,
    speed: 0.6,
    tint: [1.0, 0.55, 0.16, 0.9],
    twinkle: 1,
});

export function burn(time: number): Part {
    assert(time >= 0, 'the time is negative');

    const [x, y, z] = FIRE;
    const flame = 0.92 + 0.05 * Math.sin(time * 7.3) + 0.03 * Math.sin(time * 17.1);
    assert(flame > 0, 'the brightness of the flame is not positive');

    return {
        halos: [
            { place: [x, y + 38, z + 6], power: 0.15 * flame, size: 170, tint: FLAME_TINT },
            { place: [x, y + 30, z + 8], power: 0.08 * flame, size: 64, tint: FLAME_TINT },
        ],

        lamps: [{
            place: [x, y + 44, z + 16],
            reach: 760,
            tint: [FLAME_TINT[0] * flame, FLAME_TINT[1] * flame, FLAME_TINT[2] * flame],
        }],

        motes: [SPARKS],

        sprites: [{
            cast: 0,
            frame: find_thing('props', `fire-${Math.floor(time / FLAME_SECONDS) % FLAMES}`),
            glow: HOT,
            place: FIRE,
            sheet: 'props',
        }],
    };
}

function build_camp(): Sprite[] {
    const plants = plant_peaks(91).filter(({ place: [x, y, z] }) => (
        y > 0 || x < -CLEARING || x > CLEARING || z < -240 || z > 210
    ));

    assert(at(plants, 0).sheet === 'mountains', 'the sheet of the first plant is not mountains');

    return sort_deep([
        ...plants,
        ...build('mountains', THINGS),
        {
            cast: 1,
            frame: find_thing('mountains', 'tent'),
            glow: 1,
            place: TENT,
            sheet: 'mountains',
        },
        { cast: 1, frame: find_thing('props', 'kettle'), place: [190, 0, -62], sheet: 'props' },
        { cast: 1, frame: find_thing('props', 'blanket'), place: [-190, 0, -96], sheet: 'props' },
    ]);
}
