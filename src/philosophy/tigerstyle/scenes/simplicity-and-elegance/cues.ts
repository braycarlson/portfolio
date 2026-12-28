import { bed, effect, music } from '../../sound/cue';
import {
    BEAT,
    CROWDED,
    ENOUGH,
    ENOUGH_FROM,
    ENOUGH_LONG,
    LEFT,
    LESS_LONG,
    PHRASE_LONG,
} from './parts';
import { SNAP_FIRST } from './scene';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur'),
            music('crowded', { clips: CROWDED, clock: 'world', every: PHRASE_LONG }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.8 }),
            music('less', { long: LESS_LONG }),
            music('left', { clips: LEFT, every: PHRASE_LONG, from: LESS_LONG }),
            effect('snap', {
                clips: ['snap-1', 'snap-2', 'snap-3', 'snap-4'],
                every: BEAT,
                from: SNAP_FIRST,
            }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.5 }),
            music('enough', { clips: ENOUGH, every: ENOUGH_LONG, from: ENOUGH_FROM }),
        ],
    ],
    source: { address, table },
});
