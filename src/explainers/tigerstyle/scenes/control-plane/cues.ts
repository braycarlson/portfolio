import { bed, effect, music } from '../../sound/cue';
import { CUE_EVERY, CUES_FROM, PAGE_LONG, SPRINT_LONG, TICKS } from './score';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const CUES = Object.freeze(Array.from({ length: 16 }, (_, index) => `cue-${index + 1}`));

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur', { level: 0.6 }),
            music('cue', { clips: CUES, every: CUE_EVERY, from: CUES_FROM }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.6 }),
            music('page', { clips: ['page-1', 'page-2'], every: PAGE_LONG, from: 1.08 }),
            effect('leaf', { every: PAGE_LONG, from: 1.6 }),
            effect('leaf-back', { clips: ['leaf'], every: PAGE_LONG, from: 9 }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.6 }),
            ...TICKS.map((from, index) => effect(`tick-${index + 1}`, {
                every: SPRINT_LONG,
                from,
            })),
            effect('rub', { every: SPRINT_LONG, from: 2.95 }),
            music('race', { clips: ['race-1', 'race-2'], every: SPRINT_LONG, from: 5.88 }),
            effect('leaf', { every: SPRINT_LONG, from: 6.3 }),
            effect('leaf-back', { clips: ['leaf'], every: SPRINT_LONG, from: 11.3 }),
        ],
    ],
    source: { address, table },
});
