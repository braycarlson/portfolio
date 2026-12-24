import { describe, expect, test } from 'bun:test';
import { create_random } from '@/explainers/engine/random';
import { advance_title, read_title, TITLE_BLANK, type Title } from '../engine/title';
import { FRAME, list_frames } from './chance';

const PACE = Object.freeze({ erase: 0.6, write: 1.8 } as const);
const VISITS = 400;

describe('a painted title', () => {
    test('is written in the time it takes, and erased in the time it takes', () => {
        let title: Title = TITLE_BLANK;

        for (const _ of list_frames(PACE.write + 0.05)) {
            title = advance_title(title, PACE, true, FRAME);
        }

        expect(read_title(title)).toEqual({ cover: 1, gone: 0, grown: 1 });

        for (const _ of list_frames(PACE.erase + 0.05)) {
            title = advance_title(title, PACE, false, FRAME);
        }

        expect(title).toEqual(TITLE_BLANK);
        expect(read_title(title).cover).toBe(0);
    });

    test('never runs backward, however often somebody changes their mind', () => {
        const random = create_random(51);
        let title: Title = TITLE_BLANK;
        let wanted = false;

        for (let visit = 0; visit < VISITS; visit += 1) {
            wanted = random() < 0.5 ? !wanted : wanted;

            for (const _ of list_frames(0.02 + random() * 1.5)) {
                const next = advance_title(title, PACE, wanted, FRAME);
                const [before, after] = [read_title(title), read_title(next)];

                if (after.cover === 0) {
                    expect(before.cover === 0 || before.gone > 1).toBe(true);
                } else {
                    expect(after.grown).toBeGreaterThanOrEqual(before.grown);
                    expect(after.gone).toBeGreaterThanOrEqual(before.gone);
                }

                title = next;
            }
        }
    });
});
