import { bed, effect, music } from '../../sound/cue';
import { CASES, PULL } from './rack';
import { CLICK, LAMP_ON } from './scene';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const BEAM_AT = 0.6;
const BEAM_LONG = 10.82;
const BEAM_STAY = 1.32;
const PLACES = Object.freeze(Array.from({ length: CASES }, (_, index) => index));
const ROPES = Object.freeze(['rope-1', 'rope-2', 'rope-3']);
const SNEAK = music('sneak', {
    clips: ['sneak-1', 'sneak-2'],
    clock: 'started',
    every: 9.92,
    from: 1.6,
});
const STOPS = Object.freeze([...PLACES, CASES]);

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur', { level: 0.35 }),
            SNEAK,
            effect('torch', { clock: 'started', from: CLICK }),
            ...STOPS.map((stop) => effect(`beam-${stop}`, {
                clips: [`beam-${stop % 3 + 1}`],
                every: BEAM_LONG,
                from: BEAM_AT + stop * BEAM_STAY + 0.21,
            })),
            effect('cat', { every: BEAM_LONG, from: BEAM_AT + CASES * BEAM_STAY + 0.62 }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.4 }),
            SNEAK,
            effect('lamp', { from: LAMP_ON }),
            ...PLACES.map((place) => effect(`case-${place + 1}`, { from: 1 + place * PULL })),
            ...PLACES.map((place) => effect(`rope-${place}`, {
                clips: [ROPES[place % ROPES.length] ?? 'rope-1'],
                from: 1 + place * PULL,
            })),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.4 }),
            SNEAK,
            ...PLACES.map((place) => effect(`case-${place + 1}`, {
                from: 0.3 + place * PULL / 2,
                level: 0.8,
            })),
            ...STOPS.map((stop) => effect(`rope-${stop}`, {
                clips: [ROPES[stop % ROPES.length] ?? 'rope-1'],
                from: 0.3 + stop * PULL,
            })),
            effect('stack', { from: 2.29 }),
        ],
    ],
    source: { address, table },
});
