import { assert } from '@/assert';
import { finger_bass, type Stopped } from '../../band/fingerboard';
import { finger_piano, type Hands } from '../../band/keyboard';
import { join_takes, type Line } from '../../band/score';
import { ANSWER_LONG } from './answers';
import score from './score.json';

export const SONG_LONG = 8;

export interface Quartet {
    readonly bass: Line<Stopped>;
    readonly piano: Hands;
    readonly trumpet: Line;
}

export const ANSWERED: Quartet = Object.freeze({
    bass: finger_bass(read_answer('bass')),
    piano: finger_piano(read_answer('piano')),
    trumpet: read_answer('trumpet'),
});

export const PLAYED: Quartet = Object.freeze({
    bass: finger_bass(read_song('bass')),
    piano: finger_piano(read_song('piano')),
    trumpet: read_song('trumpet'),
});

function read_answer(voice: string): Line {
    assert(voice.length > 0, 'the voice name is empty');

    return join_takes(score, { clips: ['answers'], every: ANSWER_LONG, voice });
}

function read_song(voice: string): Line {
    assert(voice.length > 0, 'the voice name is empty');

    return join_takes(score, { clips: [`${voice}-1`, `${voice}-2`], every: SONG_LONG, voice });
}
