import { describe, expect, test } from 'bun:test';
import { read_air, read_height, read_line, read_ready, type Line } from '../band/score';
import { SAXOPHONE, TRUMPET } from '../scenes/biodigital-jazz/parts';
import { PLAYERS, read_part as read_quartet } from '../scenes/control-plane/parts';
import { read_part as read_lead } from '../scenes/dimensionality/parts';
import { ANSWERED, PLAYED } from '../scenes/primary-colors/parts';
import { read_part as read_voice } from '../scenes/simplicity-and-elegance/parts';
import { SOLOS } from '../scenes/zero-dependencies/parts';
import { find_jump } from './chance';

const BREATH_SECONDS = 8;
const LATER = 100;
const STEPS = Object.freeze([0, 1, 2] as const);

const LINES: readonly (readonly [name: string, line: Line])[] = Object.freeze([
    ['the saxophonist on the last page', SAXOPHONE],
    ['the trumpeter on the last page', TRUMPET],
    ['the trumpeter among four colors', PLAYED.trumpet],
    ['the trumpeter who answers', ANSWERED.trumpet],
    ...SOLOS.map((line, step) => (
        [`the saxophonist without a plug, step ${step}`, line] as const
    )),
    ...STEPS.flatMap((step) => [0, LATER].flatMap((clock) => [
        [`the trumpeter with three valves, step ${step}`, read_lead(step, clock).line] as const,
        [`the singer on step ${step}`, read_voice(step, clock, clock).line] as const,
    ])),
    ...STEPS.flatMap((step) => Array.from({ length: PLAYERS }, (_, player) => (
        [`saxophonist ${player} on step ${step}`, read_quartet(step, 0, player).line] as const
    ))),
]);

describe.each([
    ['the trumpeter', read_lead],
    ['the singer', read_voice],
] as const)('%s', (_, read_part) => {
    test.each(STEPS)('goes from one take to the next without a jump, step %d', (step) => {
        const jump = find_jump(64, (clock) => {
            const { line, time } = read_part(step, clock, clock);
            const reading = read_line(line, time);

            return [
                read_air(line, time),
                read_height(line, time) / 12,
                read_ready(reading, 0.35),
            ];
        });

        expect(jump).toBeLessThan(0.16);
    });
});

test.each(LINES)('%s has air for every phrase', (_, { items, phrases }) => {
    expect(phrases.length).toBeGreaterThan(0);
    expect(Math.max(...phrases.map(({ long }) => long))).toBeLessThan(BREATH_SECONDS);

    for (const { from, long } of items) {
        const sung = phrases.some((phrase) => (
            from >= phrase.from - 1e-9 && from + long <= phrase.from + phrase.long + 1e-9
        ));
        const wrapped = phrases.some((phrase) => (
            phrase.from > from && from + long <= phrase.from + phrase.long
        ));

        expect(sung || wrapped).toBe(true);
    }
});
