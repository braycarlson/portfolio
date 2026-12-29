import { assert } from '@/assert';
import { join_takes, type Line } from '../../band/score';
import { LONG } from './power';
import score from './score.json';

export const BEAT = 0.68;
export const PULLED_FROM = 0.5;
export const SOLO_LONG = BEAT * 32;

export const SOLOS: readonly Line[] = Object.freeze([
    read_solo('plugged', SOLO_LONG),
    read_solo('pulled', LONG),
    read_solo('bare', SOLO_LONG),
]);

function read_solo(clip: string, every: number): Line {
    assert(clip.length > 0, 'the clip name is empty');
    assert(every > 0, 'the loop length is not positive');

    return join_takes(score, { clips: [clip], every, voice: 'sax' });
}
