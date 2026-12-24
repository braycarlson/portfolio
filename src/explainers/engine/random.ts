import { assert } from '@/utils/assert';

export type Random = () => number;

export function create_random(seed: number): Random {
    assert(Number.isInteger(seed), 'the seed is not a whole number');

    let value = seed >>> 0;

    function next(): number {
        value = (value + 0x6D2B79F5) >>> 0;

        let mixed = Math.imul(value ^ (value >>> 15), value | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);

        const share = ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
        assert(share < 1, 'a random share is always below one');

        return share;
    }

    return next;
}
