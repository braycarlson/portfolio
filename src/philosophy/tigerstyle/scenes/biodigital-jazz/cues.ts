import { assert } from '@/assert';
import { bed, effect, music, type Cue } from '../../sound/cue';
import { BOWS_LONG } from './company';
import { SONG_LONG } from './parts';
import { BOWS_FROM, FALLS_FROM, SLAM, SLAM_FROM } from './scene';
import { read_entry } from './stage';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const PLAYERS = Object.freeze(['bass', 'piano', 'sax', 'trumpet']);

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur'),
            play_part('drums', { level: 0.9 }),
        ],
        [
            bed('air'),
            bed('murmur'),
            play_part('drums', { level: 0.9 }),
            ...PLAYERS.map((name, index) => play_part(name, {
                rise: {
                    clock: 'since',
                    from: read_entry(index + 1),
                    to: read_entry(index + 1) + 0.8,
                },
            })),
        ],
        [
            bed('air'),
            bed('murmur'),
            ...[1, 2, 3, 4].map((letter) => effect(`slam-${letter}`, {
                from: SLAM_FROM + (letter - 1) * SLAM,
            })),
            effect('confetti', { from: FALLS_FROM }),
            effect('applause', { from: 0.9 }),
            effect('applause-again', { every: BOWS_LONG, from: BOWS_FROM + BOWS_LONG }),
        ],
    ],
    source: { address, table },
});

function play_part(name: string, parts: Partial<Cue>): Cue {
    assert(name.length > 0, 'a player has a name');
    assert(parts !== null, 'a player is plain or has settings');

    return music(name, {
        clips: [`${name}-1`, `${name}-2`],
        clock: 'world',
        every: SONG_LONG,
        level: 0.78,
        ...parts,
    });
}
