import type { Vector } from '@/philosophy/engine/vector';
import { assert } from '@/assert';
import type { Look } from './scene';

const GAMMA = 2.2;
const TONES_MAX = 8;

const LOOK_BASE: Look = Object.freeze({
    blades: 1,
    cone: Object.freeze([0.62, 0.93, 0.60, 0.0014] as const),
    fan: 2.2,
    fill: 0.028,
    floor: 1,
    floor_edge: Object.freeze([-10000, 10000] as const),
    glow: 0.12,
    haze_deep: read_hex('16247c'),
    haze_middle: read_hex('8a78f0'),
    haze_pale: read_hex('ffe6cf'),
    lamp: Object.freeze([2.6, 15.6, -24] as const),
    lamp_goal: Object.freeze([-2, 9, 12] as const),
    lamp_power: 0.12,
    mist_least: 0.055,
    night: Object.freeze([0.0014, 0.0018, 0.0056] as const),
    shade_angle: 62,
    shade_goal: Object.freeze([0, 9.4, 1] as const),
    smoke_back: read_hex('efe6ff', 1.5),
    smoke_front: Object.freeze([0.1428, 0.17, 0.34] as const),
    split: 46,
    tones: read_tones([]),
    veil: 0.10,
});

export function create_look(changes: Partial<Look>): Look {
    assert(Object.keys(changes).length > 0, 'the look has no changes');

    return Object.freeze({ ...LOOK_BASE, ...changes });
}

export function read_hex(code: string, power = 1): Vector {
    assert(code.length === 6, 'the color code does not have 6 digits');
    assert(power >= 0, 'the brightness factor is negative');

    const value = Number.parseInt(code, 16);

    const [red, green, blue] = [16, 8, 0].map((shift) => (
        ((value >> shift & 255) / 255) ** GAMMA * power
    ));

    return [red ?? 0, green ?? 0, blue ?? 0];
}

export function read_tones(codes: readonly string[]): readonly number[] {
    assert(codes.length <= TONES_MAX, 'the look has more than 8 tones');

    const blank = Array.from({ length: (TONES_MAX - codes.length) * 3 }, () => 0);

    return Object.freeze([...codes.flatMap((code) => [...read_hex(code)]), ...blank]);
}
