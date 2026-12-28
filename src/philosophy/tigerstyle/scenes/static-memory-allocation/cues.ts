import { BEAT } from '../../band/groove';
import { bed, effect, music } from '../../sound/cue';
import { BREATH, START_AT, WAIT } from './scene';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const WAIT_AT = BEAT * 8;
const FETCH = WAIT_AT + WAIT;
const PLAY = BEAT * 16;

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur'),
            effect('set-kick', { from: 0.2 }),
            effect('set-floor', { from: 2.9 }),
            effect('set-snare', { from: 3.45 }),
            effect('set-ride', { from: 4 }),
            effect('set-hat', { from: 4.55 }),
            effect('set-crash', { from: 5.1 }),
            effect('count', { every: 4, from: START_AT }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.8 }),
            music('stop', { every: FETCH, from: BREATH }),
            effect('leaves', { every: FETCH, from: BREATH + 0.8 }),
            effect('miss', { every: FETCH, from: BREATH + WAIT_AT }),
            effect('fetched', { every: FETCH, from: BREATH + WAIT_AT + 1.15 }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.8 }),
            music('drums', {
                clips: ['drums-1', 'drums-2'],
                every: PLAY,
                from: BREATH,
                level: 0.88,
            }),
            music('band', {
                clips: ['band-1', 'band-2'],
                every: PLAY,
                from: BREATH,
                level: 0.88,
            }),
        ],
    ],
    source: { address, table },
});
