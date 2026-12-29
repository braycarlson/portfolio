import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at, type Vector } from '@/philosophy/engine/vector';

export const FRAME = 1 / 60;

export function create_spots(seed: number, count: number, reach: number): readonly Vector[] {
    assert(Number.isInteger(seed), 'the seed is not an integer');
    assert(count > 0, 'the number of spots is not positive');
    assert(reach > 0, 'the reach of the spots is not positive');

    const random = create_random(seed);

    return Object.freeze(Array.from({ length: count }, (): Vector => [
        mix(-reach, reach, random()),
        mix(-reach, reach, random()),
        mix(-reach, reach, random()),
    ]));
}

export function find_jump(seconds: number, read: (clock: number) => readonly number[]): number {
    assert(seconds > FRAME, 'the duration is not longer than 1 frame');
    assert(typeof read === 'function', 'the read callback is not a function');

    const frames = list_frames(seconds).map((clock) => read(clock));

    return find_worst(frames.length - 1, (index) => {
        const [before, now] = [at(frames, index), at(frames, index + 1)];

        return Math.max(...now.map((value, slot) => Math.abs(value - at(before, slot))));
    });
}

export function find_worst(count: number, measure: (index: number) => number): number {
    assert(count > 0, 'the number of cases is not positive');
    assert(typeof measure === 'function', 'the measure callback is not a function');

    let worst = -Infinity;

    for (let index = 0; index < count; index += 1) {
        const found = measure(index);
        assert(!Number.isNaN(found), 'the measured value is not a number');
        worst = Math.max(worst, found);
    }

    return worst;
}

export function list_frames(seconds: number, frame = FRAME): readonly number[] {
    assert(seconds > 0, 'the number of seconds is not positive');
    assert(frame > 0, 'the frame time is not positive');

    return Object.freeze(Array.from({ length: Math.ceil(seconds / frame) }, (_, index) => (
        index * frame
    )));
}
