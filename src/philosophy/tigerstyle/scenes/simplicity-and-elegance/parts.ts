import { assert } from '@/assert';
import { join_lines, join_takes, type Line, type Part } from '../../band/score';
import score from './score.json';

export const BEAT = 1.1;
export const CROWDED: readonly string[] = Object.freeze(['crowded-1', 'crowded-2']);
export const ENOUGH: readonly string[] = Object.freeze(['enough-1', 'enough-2']);
export const ENOUGH_FROM = 0.3;
export const ENOUGH_LONG = BEAT * 16;
export const LEFT: readonly string[] = Object.freeze(['left-1', 'left-2']);
export const PHRASE_LONG = BEAT * 8;
export const LESS_LONG = PHRASE_LONG + 0.45;

const SUNG_CROWDED = read_song(CROWDED, PHRASE_LONG);
const SUNG_ENOUGH = read_song(ENOUGH, ENOUGH_LONG);
const SUNG_LEFT = read_song(LEFT, PHRASE_LONG);
const SUNG_LESS = join_lines(read_song(['less'], 0), SUNG_LEFT, LESS_LONG);

export function read_part(step: number, clock: number, world: number): Part {
    assert(step >= 0, 'the steps are counted from zero');
    assert(clock >= 0, 'time ran backwards');
    assert(world >= 0, 'time ran backwards');

    if (step === 0) return { line: SUNG_CROWDED, time: world };

    if (step === 2) return { line: SUNG_ENOUGH, time: clock - ENOUGH_FROM };

    if (clock < LESS_LONG + SUNG_LEFT.every) return { line: SUNG_LESS, time: clock };

    return { line: SUNG_LEFT, time: clock - LESS_LONG };
}

function read_song(clips: readonly string[], every: number): Line {
    assert(clips.length > 0, 'the singer sings at least one song');
    assert(every >= 0, 'songs follow each other forwards');

    return join_takes(score, { clips, every, voice: 'voice' });
}
