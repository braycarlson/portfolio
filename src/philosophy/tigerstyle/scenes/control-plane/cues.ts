import { at } from '@/philosophy/engine/vector';
import { bed, effect, music } from '../../sound/cue';
import { SONGS } from './parts';
import { TICKS } from './score';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const CUES = at(SONGS, 0);
const PAGE = at(SONGS, 1);
const SPRINT = at(SONGS, 2);

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur', { level: 0.6 }),
            music('cue', CUES),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.6 }),
            music('page', PAGE),
            effect('leaf', { every: PAGE.every, from: 1.6 }),
            effect('leaf-back', { clips: ['leaf'], every: PAGE.every, from: 9 }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.6 }),
            ...TICKS.map((from, index) => effect(`tick-${index + 1}`, {
                every: SPRINT.every,
                from,
            })),
            effect('rub', { every: SPRINT.every, from: 2.95 }),
            music('race', SPRINT),
            effect('leaf', { every: SPRINT.every, from: 6.3 }),
            effect('leaf-back', { clips: ['leaf'], every: SPRINT.every, from: 11.3 }),
        ],
    ],
    source: { address, table },
});
