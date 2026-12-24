import { bed, effect, music, type Cue } from '../../sound/cue';
import { BEAT, BEATS_PAINT, FREEZE_AT, ROUND } from './scene';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const LOOP = BEAT * 16;
const PAINTED = BEAT * BEATS_PAINT;

const BREATH = effect('breath', { clock: 'world', every: LOOP, from: LOOP * 0.29 });
const LIGHT: Partial<Cue> = Object.freeze({
    clips: ['light-1', 'light-2', 'light-3'],
    clock: 'world',
    every: LOOP,
    level: 0.85,
});
const WALK: Partial<Cue> = Object.freeze({
    clips: ['walk-1', 'walk-2', 'walk-3'],
    clock: 'world',
    every: LOOP,
    level: 0.85,
});

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur', { level: 0.4 }),
            BREATH,
            effect('strokes', { clock: 'world', from: BEAT * 1.5 }),
            music('light', {
                ...LIGHT,
                rise: { clock: 'world', from: PAINTED / 2, to: PAINTED },
            }),
            music('walk', WALK),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.25 }),
            BREATH,
            music('walk', { ...WALK, dry: 0.12, level: 1, room: 5 }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.4 }),
            BREATH,
            effect('choke', { every: ROUND, from: FREEZE_AT }),
            music('light', LIGHT),
            music('walk', WALK),
        ],
    ],
    source: { address, table },
});
