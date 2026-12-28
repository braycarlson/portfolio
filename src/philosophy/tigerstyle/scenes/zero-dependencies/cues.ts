import { bed, effect, music } from '../../sound/cue';
import { PULLED_FROM, SOLO_LONG } from './parts';
import { LONG } from './power';
import { LETTERS_FROM } from './scene';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('hum'),
            bed('murmur', { level: 0.8 }),
            effect('letters', { clock: 'started', from: LETTERS_FROM }),
            music('plugged', { clock: 'world', every: SOLO_LONG }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.4 }),
            music('pulled', { every: LONG, from: PULLED_FROM }),
        ],
        [
            bed('air'),
            bed('candle', { rise: { clock: 'clock', from: 0.7, to: 2 } }),
            bed('murmur', { level: 0.3 }),
            music('bare', { clock: 'world', every: SOLO_LONG }),
        ],
    ],
    source: { address, table },
});
