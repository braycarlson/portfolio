import { finger_bass } from '../../band/fingerboard';
import { join_takes } from '../../band/score';
import score from './score.json';

export const BEAT = 60 / 84;
export const WALKS: readonly string[] = Object.freeze(['walk-1', 'walk-2', 'walk-3']);
export const WALK_LONG = BEAT * 16;

export const WALK = finger_bass(join_takes(score, {
    clips: WALKS,
    every: WALK_LONG,
    voice: 'bass',
}));
