import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { AudioClock } from '../audio_clock';

const BLOCK = 512 / 48_000;
const FRAME = 1 / 144;
const START = 3.2;

function read_often(total: number): readonly number[] {
    assert(total > 0, 'the number of reads is not positive');

    const clock = new AudioClock();

    return Array.from({ length: total }, (_, index) => {
        const time = index * FRAME;

        return clock.read(Math.floor(time / BLOCK) * BLOCK, START + time) - time;
    });
}

describe('AudioClock', () => {
    test('returns a time that increases evenly if the audio time changes in blocks', () => {
        const strays = read_often(400).slice(60);
        const spread = Math.max(...strays) - Math.min(...strays);

        expect(spread).toBeLessThan(0.0008);
        expect(Math.max(...strays)).toBeLessThan(1e-9);
    });

    test('returns a time that does not decrease and is not less than the audio time', () => {
        const clock = new AudioClock();
        let last = 0;

        for (let index = 0; index < 400; index += 1) {
            const time = index * FRAME;
            const audio = Math.floor(time / BLOCK) * BLOCK;
            const read = clock.read(audio, START + time);

            expect(read).toBeGreaterThanOrEqual(audio);
            expect(read).toBeGreaterThan(last - 1e-9);
            last = read;
        }
    });

    test('returns the audio time again after the context was suspended', () => {
        const clock = new AudioClock();
        clock.read(5, 100);

        const reads = Array.from({ length: 60 }, (_, index) => {
            const late = index * FRAME;

            return clock.read(5 + late, 107 + late) - 5 - late;
        });

        expect(at(reads, reads.length - 1)).toBeCloseTo(0, 9);
    });
});
