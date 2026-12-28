import { assert } from '@/assert';
import { at, is_vector, type Vector } from '@/philosophy/engine/vector';
import type { Role } from '../engine/actors';
import { perform, write_script, type Beat, type Script } from '../engine/script';
import { find_film } from '../engine/sheets';
import type { Now } from '../engine/watch';

const GESTURES_MOST = 6;
const LIDS_HALF = 0.05;
const LIDS_SHUT = 0.09;
const LOOKS_MOST = 6;

const CALM: Look = Object.freeze({ look: 'calm', since: 0 });

export interface Gesture {
    readonly film: GestureName;
    readonly holds: number;
    readonly part?: 'hold' | 'rest';
    readonly since: number;
}

export interface Look {
    readonly look: LookName;
    readonly since: number;
}

export interface Gestures extends Script {
    readonly looks: readonly Look[];
}

type GestureName =
    | 'cheer'
    | 'crouch'
    | 'point'
    | 'raise'
    | 'sit'
    | 'startle'
    | 'think'
    | 'throw'
    | 'wave'
    | 'write';

type LookName = 'awe' | 'calm' | 'glad' | 'laugh' | 'low' | 'worry';

export function find_look(looks: readonly Look[], clock: number): string {
    assert(looks.every(({ look }) => look.length > 0), 'a look has a name');
    assert(clock >= 0, 'the step has not begun');

    const { look, since } = looks.reduce((now, one) => (one.since <= clock ? one : now), CALM);
    const name = look === 'calm' ? '' : look;
    const passed = clock - since;

    if (since === 0) return name;
    if (passed < LIDS_HALF) return 'half';
    if (passed < LIDS_HALF + LIDS_SHUT) return 'shut';
    return passed < LIDS_HALF * 2 + LIDS_SHUT ? 'half' : name;
}

export function gesture(
    script: Gestures,
    { clock, time }: Now,
    place: Vector,
): Omit<Role, 'glow' | 'sheet'> {
    assert(script.sheet === 'angela', 'only she makes gestures');
    assert(clock >= 0, 'the step has not begun');
    assert(time >= clock, 'the step is older than the scene');
    assert(is_vector(place), 'she stands nowhere');

    const { clock: since, film, part } = perform(script, clock);

    return {
        clock: film === 'stand' ? time : since,
        film,
        look: find_look(script.looks, clock),
        place,
        ...part ? { part } : {},
    };
}

function is_in_order(looks: readonly Look[]): boolean {
    assert(looks.length <= LOOKS_MOST, 'her face never rests');

    return looks.every(({ since }, index) => since >= (looks[index - 1]?.since ?? 0));
}

export function plan_gestures(
    gestures: readonly Gesture[],
    looks: readonly Look[] = [],
): Gestures {
    assert(gestures.length <= GESTURES_MOST, 'she is too busy');
    assert(gestures.every(({ holds }) => holds > 0), 'a gesture is over at once');
    assert(is_in_order(looks), 'a look comes before the last one');

    const beats: Beat[] = [];
    let passed = 0;

    for (const { film, holds, part = 'hold', since } of gestures) {
        assert(since >= passed, 'she is still busy');

        const { parts = {} } = find_film('angela', film);
        const rises = since > 0 ? parts.rise : undefined;

        if (since > passed) beats.push({ film: 'stand', seconds: since - passed });
        if (rises) beats.push({ film, part: 'rise' });

        beats.push({ film, part, seconds: holds });

        if (parts.fall) beats.push({ film, part: 'fall' });

        const { starts } = write_script('angela', [0, 0], beats);
        passed = at(starts, starts.length - 1);
    }

    const script = write_script('angela', [0, 0], [...beats, { film: 'stand' }]);

    return Object.freeze({ ...script, looks });
}

export const STANDS = plan_gestures([]);
