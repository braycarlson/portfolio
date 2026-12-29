import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Rest } from '../rest';
import { at } from '../vector';

const FRAME = 1 / 60;
const FRAMES = 90;
const JUMP_MOST = 0.06;

function play(rest: Rest, wanted: boolean, frames = FRAMES): readonly number[] {
    assert(rest instanceof Rest, 'nobody comes to rest');
    assert(frames > 0, 'time does not stand still');

    return Array.from({ length: frames }, () => rest.advance(FRAME, wanted) / FRAME);
}

describe('a picture that comes to rest', () => {
    test('goes at its own speed until then', () => {
        const rest = new Rest();

        expect(play(rest, false)).toEqual(Array.from({ length: FRAMES }, () => 1));
        expect(rest.deep).toBeFalse();
    });

    test('slows down gently, stands still, and gets going again just as gently', () => {
        const rest = new Rest();
        const down = play(rest, true);

        expect(rest.deep).toBeTrue();
        expect(down.at(-1)).toBe(0);

        const up = play(rest, false);

        expect(rest.deep).toBeFalse();
        expect(up.at(-1)).toBe(1);

        const speeds = [1, ...down, ...up];
        const pairs = speeds.slice(1).map((speed, index) => [speed, at(speeds, index)] as const);
        const jumps = pairs.map(([speed, before]) => Math.abs(speed - before));

        expect(Math.max(...jumps)).toBeLessThan(JUMP_MOST);
        expect(down.toSorted((one, other) => other - one)).toEqual([...down]);
        expect(up.toSorted((one, other) => one - other)).toEqual([...up]);
    });

    test('goes on from the speed it has when somebody changes their mind', () => {
        const rest = new Rest();
        const slower = play(rest, true, 20);
        const [first] = play(rest, false, 1);

        expect(Number(first)).toBeGreaterThan(0);
        expect(Math.abs(Number(first) - Number(slower.at(-1)))).toBeLessThan(JUMP_MOST);
    });
});
