import { bed, effect, music } from '../../sound/cue';
import { BEAT } from './scene';
import { MARKS, MARKS_FIRST, PAID_LONG, ROUND } from './tab';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const BLUES = music('blues', { clock: 'world', every: BEAT * 48 });

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur'),
            BLUES,
            effect('drink', { clips: ['drink-1', 'drink-2', 'drink-3'], every: ROUND }),
            effect('chalk', {
                clips: ['chalk-1', 'chalk-2', 'chalk-3', 'chalk-4'],
                every: ROUND,
                from: 2,
                rounds: MARKS - MARKS_FIRST,
            }),
        ],
        [
            bed('air'),
            bed('murmur'),
            BLUES,
            effect('swarm'),
        ],
        [
            bed('air'),
            bed('murmur'),
            BLUES,
            effect('paid', { every: PAID_LONG, from: 1.2 }),
        ],
    ],
    source: { address, table },
});
