import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { at, is_vector, type Vector } from '@/philosophy/engine/vector';

export const FAN_LONG = 8.4;
export const ROWS = 8;
export const VALVES = 3;

const HEADS_HIGH = 14.1;
const HEADS_BEHIND = -3.6;
const STRAND_GAP = 0.165;
const WEAVE_DEEP = 0.5;

const SPLITS = Object.freeze([
    Object.freeze({ from: 0.4, high: 3.1, long: 3.4 } as const),
    Object.freeze({ from: 3.0, high: 1.55, long: 2.5 } as const),
    Object.freeze({ from: 5.0, high: 0.775, long: 2.0 } as const),
] as const);

export interface Sound {
    readonly bell: Vector;
    readonly drop: number;
    readonly known: readonly number[];
    readonly slope: number;
    readonly tangle: number;
    readonly time: number;
}

export function is_pressed(row: number, valve: number): boolean {
    assert(row < ROWS, 'the row index is out of range');
    assert(valve < VALVES, 'the valve index is out of range');

    return (row >> (VALVES - 1 - valve) & 1) === 1;
}

export function read_row(sound: Sound, row: number, far: number): number {
    assert(row < ROWS, 'the row index is out of range');
    assert(sound.known.length === VALVES, 'the number of valves is incorrect');
    assert(far >= 0, 'the distance from the bell is negative');

    let high = 0;

    for (const [valve, split] of SPLITS.entries()) {
        const side = is_pressed(row, valve) ? -1 : 1;
        const parted = smooth(split.from, split.from + split.long, far);
        high += side * split.high * at(sound.known, valve) * parted;
    }

    assert(Number.isFinite(high), 'the height of the branch is not finite');

    return high;
}

export function read_middle(sound: Sound, far: number): number {
    assert(is_vector(sound.bell), 'the bell position is not a valid vector');
    assert(far >= 0, 'the distance from the bell is negative');

    const { bell, drop, slope } = sound;
    const rise = slope * 3.4 * (1 - Math.exp(-far / 3.4));
    const high = bell[1] + rise - drop * smooth(0.6, 8.6, far);
    assert(Number.isFinite(high), 'the height of the sound is not finite');

    return high;
}

export function read_strand(sound: Sound, row: number, far: number): Vector {
    assert(row < ROWS, 'the row index is out of range');
    assert(sound.tangle >= 0, 'the tangle is negative');
    assert(far >= 0, 'the distance from the bell is negative');

    const { bell, tangle, time } = sound;
    const beside = (ROWS / 2 - 0.5 - row) * STRAND_GAP;
    const passed = smooth(FAN_LONG + 0.5, FAN_LONG + 6, far) * tangle;
    const wave = 0.20 * smooth(0, 4, far) * Math.sin(far * 0.85 - time * 3.1);
    const own = 0.10 * Math.sin(far * 1.7 - time * 4.3 + row * 1.9) * at(sound.known, 2);
    const spread = read_row(sound, row, far) * (1 - 0.78 * tangle);
    const fanned = read_middle(sound, far) + spread + beside + wave + own;
    const pace = 0.85 + 0.12 * Math.sin(row * 2.4);
    const angle = far * 0.62 - time * pace + row * Math.PI * 2 / ROWS;
    const wide = 2.35 + 0.5 * Math.sin(far * 0.8 + row * 2.3);

    return [
        bell[0] + far,
        mix(fanned, HEADS_HIGH + Math.sin(angle) * wide, passed),
        mix(
            mix(bell[2], -0.7, smooth(0, 7, far)),
            HEADS_BEHIND + Math.cos(angle) * wide * WEAVE_DEEP,
            passed,
        ),
    ];
}
