import { describe, expect, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { Warmup } from '../warmup';

interface Browser {
    readonly busy: boolean;
    readonly kit: number;
    readonly stall: number;
}

interface Frame {
    readonly left: number;
    readonly seconds: number;
}

const FRAME = 1 / 144;
const KITS = 6;

const FREE = Object.freeze({ busy: false, kit: 2.5, stall: FRAME });
const SERIAL = Object.freeze({ busy: true, kit: 0.6, stall: 0.6 });
const SHARING = Object.freeze({ busy: false, kit: 0.7, stall: 0.13 });

function list_frames({ kit, stall }: Browser): Frame[] {
    assert(kit >= stall, 'a stop is a part of the building');
    assert(stall > 0, 'the last frame takes time');

    const smooth = Math.round((kit - stall) / FRAME);

    return Array.from({ length: KITS }, (_, index) => [
        ...Array.from({ length: smooth }, () => ({ left: KITS - index, seconds: FRAME })),
        { left: KITS - index - 1, seconds: stall },
    ]).flat();
}

function warm(browser: Browser): number {
    assert(browser.kit > 0, 'building takes time');

    const warmup = new Warmup(KITS, browser.busy);
    let time = 0;

    for (const { left, seconds } of list_frames(browser)) {
        if (warmup.over) break;

        time += seconds;
        warmup.note(seconds, left);
    }

    assert(time >= 0, 'time ran backwards');

    return time;
}

describe('the picture stands still while programs are built', () => {
    test('a browser that stops for every program is given time for all of them', () => {
        expect(warm(SERIAL)).toBeCloseTo(KITS * SERIAL.kit, 1);
        expect(warm(SHARING)).toBeCloseTo(KITS * SHARING.kit, 1);
    });

    test('a browser that builds beside the picture lets go after the first', () => {
        expect(warm(FREE)).toBeCloseTo(FREE.kit, 1);
    });

    test('everything that is ready at once needs no wait', () => {
        expect(new Warmup(0, true).over).toBeTrue();
        expect(warm({ busy: true, kit: 0.03, stall: 0.03 })).toBeCloseTo(KITS * 0.03, 5);
        expect(warm({ busy: false, kit: 0.03, stall: 0.03 })).toBeCloseTo(KITS * 0.03, 5);
    });

    test('nobody waits much longer than eight seconds', () => {
        expect(warm({ busy: true, kit: 5, stall: 0.9 })).toBeWithin(8, 9);
        expect(warm({ busy: false, kit: 20, stall: FRAME })).toBeWithin(8, 9);
    });

    test('a visit to another tab does not use up the wait', () => {
        const warmup = new Warmup(KITS, true);
        warmup.note(60, KITS);

        expect(warmup.over).toBeFalse();
    });
});
