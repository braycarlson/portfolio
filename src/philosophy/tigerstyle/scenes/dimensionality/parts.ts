import { assert } from '@/assert';
import { join_lines, join_takes, type Line, type Part } from '../../band/score';
import { LISTENERS_FROM, LOOP_AT, LOOP_LONG } from './valves';
import score from './score.json';

export const ANSWER_FROM = 0.5;
export const BEAT = 0.62;
export const ANSWER_LONG = BEAT * 16;

const ANSWER = read_lead(['answer-1', 'answer-2'], ANSWER_LONG);
const CHOICES = read_lead(['choices-1', 'choices-2'], LOOP_LONG);
const LISTENERS = read_lead(['listeners-1', 'listeners-2'], LOOP_LONG);
const OPENING = join_lines(read_lead(['opening'], 0), CHOICES, LOOP_AT);

export function read_part(step: number, clock: number): Part {
    assert(step >= 0, 'the steps are counted from zero');
    assert(clock >= 0, 'time ran backwards');

    if (step === 2) return { line: ANSWER, time: clock - ANSWER_FROM };
    if (step === 1) return { line: LISTENERS, time: clock + LISTENERS_FROM - LOOP_AT };
    if (clock < LOOP_AT + CHOICES.every) return { line: OPENING, time: clock };

    return { line: CHOICES, time: clock - LOOP_AT };
}

function read_lead(clips: readonly string[], every: number): Line {
    assert(clips.length > 0, 'the trumpeter plays at least one take');
    assert(every >= 0, 'takes follow each other forwards');

    return join_takes(score, { clips, every, voice: 'lead' });
}
