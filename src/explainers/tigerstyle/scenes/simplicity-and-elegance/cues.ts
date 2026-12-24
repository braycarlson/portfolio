import { bed, effect, music } from '../../sound/cue';
import { BEAT, SNAP_FIRST } from './scene';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const PHRASE = BEAT * 8;

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur'),
            music('crowded', {
                clips: ['crowded-1', 'crowded-2'],
                clock: 'world',
                every: PHRASE,
            }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.8 }),
            music('less', { long: PHRASE + 0.45 }),
            music('left', { clips: ['left-1', 'left-2'], every: PHRASE, from: PHRASE + 0.45 }),
            effect('snap', {
                clips: ['snap-1', 'snap-2', 'snap-3', 'snap-4'],
                every: BEAT,
                from: SNAP_FIRST,
            }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.5 }),
            music('enough', { clips: ['enough-1', 'enough-2'], every: BEAT * 16, from: 0.3 }),
        ],
    ],
    source: { address, table },
});
