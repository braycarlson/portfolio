import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { count_seconds, find_span, find_speed } from '../engine/actors';
import type { Beat, Script } from '../engine/script';
import { find_film, SHEETS, type SheetName } from '../engine/sheets';

type Move = Pick<Beat, 'film' | 'part' | 'rate'>;

const CAT = find_speed('ellie', 'trot');

export const MOVES = Object.freeze({
    alarm: { film: 'wary', part: 'alarm' },
    asleep: { film: 'rest', part: 'asleep' },
    calm: { film: 'wary', part: 'calm' },
    carry: { film: 'carry', rate: find_speed('angela', 'walk') / CAT },
    drowse: { film: 'rest', part: 'drowse' },
    ease: { film: 'wary', part: 'ease' },
    follow: { film: 'trot', rate: find_speed('angela', 'walk') / CAT },
    fright: { film: 'wary', part: 'fright' },
    get_up: { film: 'lie', part: 'get_up' },
    heed: { film: 'wary', part: 'heed' },
    hold: { film: 'hold' },
    hurry: { film: 'gallop' },
    leap: { film: 'pounce', part: 'leap' },
    lie_down: { film: 'lie', part: 'lie_down' },
    loaf: { film: 'lie', part: 'loaf' },
    look_around: { film: 'sit' },
    look_down: { film: 'peer' },
    look_out: { film: 'sit', part: 'look_out' },
    look_up: { film: 'gaze' },
    lurk: { film: 'pounce', part: 'lurk' },
    nap: { film: 'nap' },
    notice: { film: 'wary', part: 'notice' },
    purr: { film: 'purr' },
    rise: { film: 'down', part: 'rise' },
    settle: { film: 'down', part: 'settle' },
    sit: { film: 'sit', part: 'sit' },
    sit_back: { film: 'down', part: 'sit_back' },
    stand: { film: 'stand' },
    stretch: { film: 'stretch' },
    strike: { film: 'pounce', part: 'strike' },
    tilt: { film: 'sit', part: 'tilt' },
    wash: { film: 'wash', part: 'wash' },
    wiggle: { film: 'pounce', part: 'wiggle' },
} as const satisfies Readonly<Record<string, Move>>);

export function count_move(sheet: SheetName, { film: name, part, rate = 1 }: Move): number {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(name.length > 0, 'the film name is empty');
    assert(part !== '', 'the part name is empty');
    assert(rate > 0, 'the playback rate of the film is not positive');

    const film = find_film(sheet, name);
    const lasts = count_seconds(film, find_span(film, part)) / rate;
    assert(lasts > 0, 'the duration of the move is not positive');

    return lasts;
}

export function find_strike({ beats, sheet, starts }: Script): number {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(starts.length > beats.length, 'the script has too few start times');

    const index = beats.findIndex(({ film, part }) => (
        film === MOVES.leap.film && part === MOVES.leap.part
    ));

    assert(index >= 0, 'the script contains no leap');

    return at(starts, index) + count_move(sheet, MOVES.strike);
}
