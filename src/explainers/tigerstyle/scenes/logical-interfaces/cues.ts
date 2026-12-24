import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { bed, effect, music, type Cue } from '../../sound/cue';
import { NIGHTS } from './machine';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

interface Parts {
    readonly away: string;
    readonly load: string;
    readonly press: string;
}

function play_song(step: number, index: number, parts: Parts): readonly Cue[] {
    assert(step < NIGHTS.length, 'the scene has no such step');
    assert(index >= 0, 'the songs are counted from zero');
    assert(parts !== null, 'the machine has moving parts');

    const { long: every, songs } = at(NIGHTS, step);
    const { away, cracked, ends, loads, plays, pressed } = at(songs, index);

    return [
        effect(parts.press, { every, from: pressed }),
        effect(parts.load, { every, from: loads }),
        cracked
            ? effect('cracked', { every, from: plays })
            : music('tune', {
                clips: ['tune-1', 'tune-2'],
                every,
                from: plays,
                long: ends - plays,
            }),
        effect(parts.away, { every, from: ends, long: away - ends + 0.1 }),
    ];
}

export const PROGRAM: Program = Object.freeze({
    sheet: [
        [
            bed('air'),
            bed('murmur', { level: 1.6 }),
            ...play_song(0, 0, { away: 'away-1', load: 'load-1', press: 'press-1' }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 0.7 }),
            ...play_song(1, 0, { away: 'away-2', load: 'load-2', press: 'press-2' }),
        ],
        [
            bed('air'),
            bed('murmur', { level: 1.3 }),
            ...play_song(2, 0, { away: 'away-1', load: 'load-3', press: 'press-3' }),
            ...play_song(2, 1, { away: 'away-2', load: 'load-4', press: 'press-1' }),
        ],
    ],
    source: { address, table },
});
