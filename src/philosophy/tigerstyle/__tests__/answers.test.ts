import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import {
    ANSWER_LONG,
    ANSWERS,
    BANDS,
    read_leaving,
    read_reply,
    read_tap,
    TAP_AT,
    type Reply,
} from '../scenes/primary-colors/answers';
import { find_jump, FRAME, list_frames } from './chance';

const FRAMES = list_frames(ANSWER_LONG);
const TAKEN_SECONDS = Object.freeze([120, 86_400, 518_400, 1]);

function find_heard(index: number): number {
    assert(index < ANSWERS.length, 'the answer index is out of range');

    const first = FRAMES.find((clock) => read_reply(at(ANSWERS, index), clock).heard > 0.5);
    assert(first !== undefined, 'the answer is not audible in any frame');

    return first;
}

test('the answers are heard in the order of the latencies that they represent', () => {
    const heard = ANSWERS.map((_, index) => find_heard(index));
    const order = heard.map((_, index) => index).sort((a, b) => at(heard, a) - at(heard, b));
    const real = heard.map((_, index) => index)
        .sort((a, b) => at(TAKEN_SECONDS, a) - at(TAKEN_SECONDS, b));

    expect(order).toEqual(real);
    expect(BANDS).toBe(ANSWERS.flatMap(({ spots }) => spots).length);
});

describe('read_tap', () => {
    test('rises before the tap and returns 0 at the tap', () => {
        const before = FRAMES.filter((clock) => clock < TAP_AT).map(read_tap);

        expect(Math.max(...before)).toBeGreaterThan(0.4);
        expect(read_tap(TAP_AT)).toBe(0);
        expect(Math.min(...FRAMES.map(read_tap))).toBeGreaterThanOrEqual(0);
    });

    test('changes by less than 0.12 between two frames', () => {
        expect(find_jump(ANSWER_LONG * 2, (clock) => [read_tap(clock)])).toBeLessThan(0.12);
    });
});

describe.each([['piano', 0], ['bass', 1], ['trumpet', 2], ['drums', 3]] as const)(
    'the answer of the %s',
    (_, index) => {
        const answer = at(ANSWERS, index);

        test('is not heard before the tap', () => {
            for (const clock of FRAMES.filter((time) => time < TAP_AT)) {
                expect(read_reply(answer, clock).heard).toBe(0);
            }
        });

        test('has ended in the last frame of the loop', () => {
            const { gone, heard, written } = read_reply(answer, ANSWER_LONG - FRAME);

            expect([gone, heard, written]).toEqual([1, 0, 0]);
        });

        test('read_leaving ends the answer within 1 second from any moment', () => {
            for (const clock of [0, 1.3, 2.4, 4.5, 7.2, 9, 11.5]) {
                let reply: Reply = read_reply(answer, clock);

                for (let spent = 0; spent < 1; spent += FRAME) {
                    const next = read_leaving(reply, FRAME);

                    expect(next.heard).toBeLessThanOrEqual(reply.heard);
                    expect(next.written).toBeLessThanOrEqual(reply.written);
                    expect(next.gone).toBeGreaterThanOrEqual(reply.gone);
                    reply = next;
                }

                expect([reply.gone, reply.heard, reply.written]).toEqual([1, 0, 0]);
            }
        });
    },
);
