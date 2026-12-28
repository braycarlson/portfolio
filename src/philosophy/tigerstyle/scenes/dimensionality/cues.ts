import { bed, effect, music } from '../../sound/cue';
import { ANSWER_FROM, ANSWER_LONG } from './parts';
import { LEARNS, LISTENERS_FROM, LOOP_AT, LOOP_LONG } from './valves';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur', { level: 0.8 }),
            music('opening', { long: LOOP_AT }),
            ...LEARNS.map((from, index) => effect(`split-${index + 1}`, { from })),
            music('choices', {
                clips: ['choices-1', 'choices-2'],
                every: LOOP_LONG,
                from: LOOP_AT,
            }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.8 }),
            music('listeners', {
                clips: ['listeners-1', 'listeners-2'],
                every: LOOP_LONG,
                from: LOOP_AT - LISTENERS_FROM,
            }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.8 }),
            music('answer', {
                clips: ['answer-1', 'answer-2'],
                every: ANSWER_LONG,
                from: ANSWER_FROM,
            }),
        ],
    ],
    source: { address, table },
});
