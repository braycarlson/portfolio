import { assert } from '@/assert';
import { BEAT } from '../../band/groove';
import { finger_bass } from '../../band/fingerboard';
import { finger_piano } from '../../band/keyboard';
import { join_takes, type Line } from '../../band/score';
import score from './score.json';

export const SONG_LONG = BEAT * 16;

export const BASS = finger_bass(read_song('bass'));
export const PIANO = finger_piano(read_song('piano'));
export const SAXOPHONE = read_song('sax');
export const TRUMPET = read_song('trumpet');

function read_song(voice: string): Line {
    assert(voice.length > 0, 'the voice name is empty');

    return join_takes(score, { clips: [`${voice}-1`, `${voice}-2`], every: SONG_LONG, voice });
}
