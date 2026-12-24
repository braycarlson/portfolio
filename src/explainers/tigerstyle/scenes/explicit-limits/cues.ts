import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { bed, effect, music, type Cue } from '../../sound/cue';
import { POURS } from './pours';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const LOUNGE: Partial<Cue> = Object.freeze({
    clips: ['lounge-1', 'lounge-2'],
    every: at(POURS, 2).end * 8,
});
const SETTLED = music('lounge', { ...LOUNGE, clock: 'started', from: 0.8 });

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur'),
            pour('serve', 0, 0),
            pour('tip', 0, 1.15),
            pour('spill', 0, 1.94),
            SETTLED,
        ],
        [
            bed('air'),
            bed('murmur'),
            pour('serve', 1, 0),
            pour('line', 1, 0.9),
            pour('pour-line', 1, 2.94),
            SETTLED,
        ],
        [
            bed('air'),
            bed('murmur'),
            effect('glass', {
                clips: ['glass-1', 'glass-2', 'glass-3'],
                clock: 'since',
                every: at(POURS, 2).end,
            }),
            music('lounge-poured', { ...LOUNGE, clock: 'since' }),
        ],
    ],
    source: { address, table },
});

function pour(name: string, step: number, from: number): Cue {
    assert(name.length > 0, 'a pour has a name');
    assert(step < POURS.length, 'the scene has no such step');
    assert(from >= 0, 'a pour belongs to its own round');

    return effect(name, { clock: 'since', every: at(POURS, step).end, from });
}
