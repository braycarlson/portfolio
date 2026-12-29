import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { scale, type Vector } from '@/philosophy/engine/vector';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';
import { CAMERA, LINE } from '../sets/studio';
import { find_height } from './garlands';

const FADE = 7;
const FAINT = 0.01;
const FLASH: Vector = Object.freeze([1.0, 0.98, 0.92] as const);
const GAP: Vector = Object.freeze([11, -21, 1] as const);
const LENS = 92;
const PALE: Vector = Object.freeze([1.0, 0.86, 0.66] as const);
const PICTURES = 6;
const PIN = 3;
const RIDE = 80;
const RING_SECONDS = 0.6;
const RISES: readonly [number, number] = Object.freeze([0.5, 1.2] as const);
const SLOT = 138;

export type Print = 'print-three' | 'print-two';

export interface Photograph {
    readonly print: Print;
    readonly since: number;
    readonly x: number;
}

export function find_arrival(x: number): number {
    assert(Number.isFinite(x), 'the x coordinate of the print is not finite');
    assert(x > CAMERA[0], 'the print is not to the right of the camera');

    return RISES[1] + (x - CAMERA[0]) / RIDE;
}

export function flash(since: number): Part {
    assert(Number.isFinite(since), 'the time since the shutter release is not finite');
    assert(FADE > 0, 'the decay rate of the flash is not positive');

    const share = since < 0 ? 0 : Math.exp(-FADE * since);
    if (share < FAINT) return {};

    const lens: Vector = [CAMERA[0], LENS, CAMERA[2] + 4];

    return {
        halos: [
            { place: lens, power: 0.9 * share, size: 190, tint: FLASH },
            { place: lens, power: 1.5 * share, size: 52, tint: FLASH },
        ],
        lamps: [{
            place: [CAMERA[0], LENS + 20, 60],
            reach: 560,
            tint: scale(FLASH, 4 * share),
        }],
    };
}

export function hang_print({ print, since, x }: Photograph): Part {
    assert(print.length > 0, 'the name of the print is empty');
    assert(Number.isFinite(since), 'the time since the shutter release is not finite');
    assert(x > CAMERA[0], 'the print is not to the right of the camera');

    if (since < RISES[0]) return {};

    const ridden = clamp((since - RISES[1]) / (find_arrival(x) - RISES[1]), 0, 1);
    const at_x = Math.round(mix(CAMERA[0], x, smooth(0, 1, ridden)));
    const line = Math.round(find_height(LINE, at_x));
    const y = Math.round(mix(SLOT, line, smooth(RISES[0], RISES[1], since)));

    return {
        lamps: [{ place: [at_x, y - 20, LINE.z + 60], reach: 110, tint: PALE }],
        sprites: [
            {
                cast: 0,
                frame: find_thing('props', print),
                place: [at_x, y, LINE.z + 1],
                sheet: 'props',
            },
            ...since < RISES[1] ? [] : [{
                cast: 0,
                frame: find_thing('props', 'pin'),
                place: [at_x, y + PIN, LINE.z + 2] as const,
                sheet: 'props' as const,
            }],
        ],
    };
}

export function mark_gap(x: number, since: number): Part {
    assert(Number.isFinite(x), 'the x coordinate of the print is not finite');
    assert(Number.isFinite(since), 'the time since the difference was found is not finite');

    if (since < 0) return {};

    const picture = Math.min(Math.floor(since / RING_SECONDS * PICTURES), PICTURES - 1);

    return {
        sprites: [{
            cast: 0,
            frame: find_thing('props', `ring-${picture}`),
            glow: 1,
            place: [x + GAP[0], Math.round(find_height(LINE, x)) + GAP[1], LINE.z + GAP[2] + 2],
            sheet: 'props',
        }],
    };
}
