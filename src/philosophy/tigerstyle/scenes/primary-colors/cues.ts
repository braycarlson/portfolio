import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { bed, effect, music, type Cue } from '../../sound/cue';
import { ANSWER_LONG, ANSWERED_FROM, TAP_AT } from './answers';
import { SONG_LONG } from './parts';
import { FILLS, LINES } from './sketch';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const OUTLINE: Partial<Cue> = Object.freeze({
    clips: ['outline-1', 'outline-2'],
    clock: 'world',
    every: SONG_LONG,
});
const PLAYERS = Object.freeze(['piano', 'bass', 'trumpet', 'drums']);

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur', { level: 0.6 }),
            effect('pen', { from: at(LINES, 0).from }),
            music('outline', { ...OUTLINE, rise: { clock: 'clock', from: 3, to: 9 } }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.7 }),
            ...FILLS.map(({ from }, index) => effect(`fill-${index + 1}`, { from })),
            ...PLAYERS.map(play_part),
            music('outline', {
                ...OUTLINE,
                fall: { clock: 'clock', from: at(FILLS, 2).from, to: at(FILLS, 2).until },
            }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.7 }),
            effect('tap', { every: ANSWER_LONG, from: TAP_AT }),
            music('answers', { every: ANSWER_LONG, from: ANSWERED_FROM }),
        ],
    ],
    source: { address, table },
});

function play_part(name: string, index: number): Cue {
    assert(name.length > 0, 'the player name is empty');
    assert(index < FILLS.length, 'the player index is out of range');

    const { until } = at(FILLS, index);

    return music(name, {
        clips: [`${name}-1`, `${name}-2`],
        clock: 'world',
        every: SONG_LONG,
        level: 0.85,
        rise: { clock: 'clock', from: until + 0.1, to: until + 0.9 },
    });
}
