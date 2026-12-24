import { mix } from '@/explainers/engine/easing';
import { create_random } from '@/explainers/engine/random';
import { assert } from '@/utils/assert';
import { at, type Vector } from '@/explainers/engine/vector';

export const FRAME = 1 / 60;

export function create_spots(seed: number, count: number, reach: number): readonly Vector[] {
    assert(Number.isInteger(seed), 'the seed is not a whole number');
    assert(count > 0, 'there is at least one spot');
    assert(reach > 0, 'the spots are spread over some room');

    const random = create_random(seed);

    return Object.freeze(Array.from({ length: count }, (): Vector => [
        mix(-reach, reach, random()),
        mix(-reach, reach, random()),
        mix(-reach, reach, random()),
    ]));
}

export function find_jump(seconds: number, read: (clock: number) => readonly number[]): number {
    assert(seconds > FRAME, 'watching takes longer than one frame');
    assert(typeof read === 'function', 'there is nothing to watch');

    const frames = list_frames(seconds).map((clock) => read(clock));

    return find_worst(frames.length - 1, (index) => {
        const [before, now] = [at(frames, index), at(frames, index + 1)];

        return Math.max(...now.map((value, slot) => Math.abs(value - at(before, slot))));
    });
}

export function find_worst(count: number, measure: (index: number) => number): number {
    assert(count > 0, 'there is nothing to go through');
    assert(typeof measure === 'function', 'there is nothing to measure');

    let worst = -Infinity;

    for (let index = 0; index < count; index += 1) {
        const found = measure(index);
        assert(!Number.isNaN(found), 'a measure is a number');
        worst = Math.max(worst, found);
    }

    return worst;
}

export function list_frames(seconds: number, frame = FRAME): readonly number[] {
    assert(seconds > 0, 'watching takes time');
    assert(frame > 0, 'a frame takes time');

    return Object.freeze(Array.from({ length: Math.ceil(seconds / frame) }, (_, index) => (
        index * frame
    )));
}
