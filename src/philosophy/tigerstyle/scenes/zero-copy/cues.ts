import { bed, effect, music } from '../../sound/cue';
import { BEAT_LONG } from './dance';
import { PHRASE } from './sound';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const ARRIVES = 13;
const NEEDLE_AT = 2.6;
const RECORD = 9.6;
const SETS_OFF = BEAT_LONG * 4;

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('crackle'),
            bed('murmur', { level: 0.7 }),
            effect('needle', { clock: 'started', from: NEEDLE_AT + 0.3 }),
            music('record', {
                clips: ['record-1', 'record-2'],
                clock: 'started',
                every: RECORD,
                from: NEEDLE_AT + 0.8,
            }),
        ],
        [
            bed('air'),
            bed('crackle'),
            bed('murmur', { level: 0.7 }),
            music('copy-1', { every: PHRASE, from: 0.2 }),
            effect('cutter-1', { every: PHRASE, from: 2 }),
            music('copy-2', { every: PHRASE, from: 3.4 }),
            effect('cutter-2', { every: PHRASE, from: 4.8 }),
            music('copy-3', { every: PHRASE, from: 6.2 }),
            music('far', { every: PHRASE, from: 7.4 }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.7 }),
            music('dance', { clips: ['dance-1', 'dance-2'], every: BEAT_LONG * 16 }),
            effect('step', {
                clips: ['step-1', 'step-2', 'step-3', 'step-4'],
                every: BEAT_LONG,
                from: SETS_OFF,
                rise: { clock: 'clock', from: SETS_OFF, least: 0.35, to: ARRIVES },
            }),
        ],
    ],
    source: { address, table },
});
