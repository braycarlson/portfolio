import { bed, effect, music } from '../../sound/cue';
import { BEAT, HONK_EVERY } from './scene';
import { CYCLE } from './traffic';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const PHRASE = BEAT * 16;

const GROOVE = music('groove', {
    clips: ['groove-1', 'groove-2'],
    clock: 'world',
    every: PHRASE,
});
const PASSES = Object.freeze([1.4, 4.7, 8.1, 10.6]);
const PASSES_LONG = 13;

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('idle', { level: 0.7 }),
            bed('street'),
            music('inside', { clock: 'world', every: PHRASE }),
            effect('honk', { clips: ['honk-1', 'honk-2'], every: HONK_EVERY, from: 1.5 }),
            effect('beep', { clips: ['beep-1', 'beep-2'], every: HONK_EVERY, from: 2.7 }),
            effect('crawl', { clips: ['crawl-1', 'crawl-2'], every: CYCLE }),
        ],
        [
            bed('street'),
            GROOVE,
            ...PASSES.map((from, index) => effect(`pass-${index + 1}`, {
                every: PASSES_LONG,
                from,
            })),
        ],
        [
            bed('idle', { level: 0.8, rise: { clock: 'clock', from: 4, to: 5.6 } }),
            bed('street'),
            GROOVE,
            effect('bus'),
        ],
    ],
    source: { address, table },
});
