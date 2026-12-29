import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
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
    assert(kit >= stall, 'the build time of a kit is less than the stall time');
    assert(stall > 0, 'the stall time is not positive');

    const smooth = Math.round((kit - stall) / FRAME);

    return Array.from({ length: KITS }, (_, index) => [
        ...Array.from({ length: smooth }, () => ({ left: KITS - index, seconds: FRAME })),
        { left: KITS - index - 1, seconds: stall },
    ]).flat();
}

function warm(browser: Browser): number {
    assert(browser.kit > 0, 'the build time of a kit is not positive');

    const warmup = new Warmup(KITS, browser.busy);
    let time = 0;

    for (const { left, seconds } of list_frames(browser)) {
        if (warmup.over) break;

        time += seconds;
        warmup.note(seconds, left);
    }

    assert(time >= 0, 'the time is negative');

    return time;
}

describe('Warmup', () => {
    test('waits for all kits if the builds block the frames', () => {
        expect(warm(SERIAL)).toBeCloseTo(KITS * SERIAL.kit, 1);
        expect(warm(SHARING)).toBeCloseTo(KITS * SHARING.kit, 1);
    });

    test('waits only for the first kit if the builds do not block the frames', () => {
        expect(warm(FREE)).toBeCloseTo(FREE.kit, 1);
    });

    test('is over immediately if no kits are left to build', () => {
        expect(new Warmup(0, true).over).toBeTrue();
        expect(warm({ busy: true, kit: 0.03, stall: 0.03 })).toBeCloseTo(KITS * 0.03, 5);
        expect(warm({ busy: false, kit: 0.03, stall: 0.03 })).toBeCloseTo(KITS * 0.03, 5);
    });

    test('is over after 8 to 9 seconds if the builds are slow', () => {
        expect(warm({ busy: true, kit: 5, stall: 0.9 })).toBeWithin(8, 9);
        expect(warm({ busy: false, kit: 20, stall: FRAME })).toBeWithin(8, 9);
    });

    test('a pause of 60 seconds does not end the warmup', () => {
        const warmup = new Warmup(KITS, true);
        warmup.note(60, KITS);

        expect(warmup.over).toBeFalse();
    });
});
