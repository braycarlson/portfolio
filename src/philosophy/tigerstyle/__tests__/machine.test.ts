import { describe, expect, test } from 'bun:test';
import { at } from '@/philosophy/engine/vector';
import { read_machine, read_press } from '../scenes/logical-interfaces/machine';
import { find_jump, FRAME, list_frames } from './chance';

const NIGHTS = Object.freeze([[0, 16], [1, 15.4], [2, 18.6]] as const);

describe.each(NIGHTS)('the jukebox on step %d', (step, long) => {
    const frames = list_frames(long);

    test('lowers the needle only when the record is in position', () => {
        for (const clock of frames) {
            const { lift, needle, tray } = read_machine(step, clock);

            if (needle > 0.05) expect(Math.min(lift, tray)).toBeGreaterThan(0.95);
        }
    });

    test('plays only while the needle is down', () => {
        const played = frames.filter((clock) => read_machine(step, clock).playing > 0);

        expect(played.length * FRAME).toBeGreaterThan(4);

        for (const clock of played) expect(read_machine(step, clock).needle).toBeGreaterThan(0.95);
    });

    test('plays the song of the button that was pressed', () => {
        for (let index = 1; index < frames.length; index += 1) {
            const [before, now] = [at(frames, index - 1), at(frames, index)];
            const [last, next] = [read_machine(step, before).late, read_machine(step, now).late];

            const [waits, plays] = [next < 0, last >= 0];

            if (waits) continue;

            if (plays) {
                if (next > last) continue;
            }

            const press = read_press(step, now);

            expect(press.key).toBe(read_machine(step, now).key);
            expect(press.near).toBeGreaterThan(0.95);
            expect(press.push).toBeGreaterThan(0.95);
        }
    });

    test('changes by less than 0.21 between two frames', () => {
        const jump = find_jump(long * 2, (clock) => {
            const { down, finder, lift, needle, tray } = read_machine(step, clock);
            const { near, push } = read_press(step, clock);

            return [down, finder, lift, near, needle, push, tray];
        });

        expect(jump).toBeLessThan(0.21);
    });
});

test('the jukebox does not play a cracked record', () => {
    const refused = list_frames(18.6).map((clock) => read_machine(2, clock));

    expect(refused.some(({ cracked }) => cracked)).toBe(true);

    for (const { cracked, lamp, playing } of refused) {
        if (cracked) expect(playing).toBe(0);

        if (lamp > 0) expect(cracked).toBe(true);
    }
});
