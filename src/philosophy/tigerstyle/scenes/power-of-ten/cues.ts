import { at } from '@/philosophy/engine/vector';
import { bed, music } from '../../sound/cue';
import { PIECES } from './playing';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const [TEN, SCALE] = PIECES.map(({ presses }) => at(presses, 0).from);
const BLOOM = at(at(PIECES, 0).presses, 9).from;

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur', { level: 0.6 }),
            music('ten', { every: at(PIECES, 0).long, from: TEN, level: 0.9 }),
            music('bloom', {
                clips: ['bloom-1', 'bloom-2', 'bloom-3'],
                every: at(PIECES, 0).long,
                from: BLOOM,
                level: 0.7,
            }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.5 }),
            music('practice', { every: at(PIECES, 1).long, from: SCALE }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.8 }),
            music('play', {
                clips: ['play-1', 'play-2'],
                every: at(PIECES, 2).long,
                from: at(PIECES, 2).breath,
                level: 0.85,
            }),
            music('band', {
                clips: ['band-1', 'band-2', 'band-3'],
                every: at(PIECES, 2).long,
                from: at(PIECES, 2).breath,
                level: 0.85,
            }),
        ],
    ],
    source: { address, table },
});
