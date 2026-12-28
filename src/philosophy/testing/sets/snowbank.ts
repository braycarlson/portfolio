import { assert } from '@/assert';
import { is_vector, type Pair, type Vector } from '@/philosophy/engine/vector';
import { STANDS } from '../cast/gestures';
import type { Light } from '../cast/lanterns';
import type { Sprite } from '../engine/moment';
import type { Part } from '../engine/parts';
import type { Now } from '../engine/watch';
import { build_bank, hang_row, stand_aside } from './bank';
import { plant_peaks, SNOW } from './peaks';

const HOOKS: readonly Pair[] = Object.freeze([
    [-166, 93],
    [-69, 97],
    [25, 103],
    [133, 99],
    [234, 98],
]);

export const SNOWBANK: readonly Sprite[] = Object.freeze(build_bank('mountains', plant_peaks(41)));

export function brave(now: Now, narrow?: Vector, script = STANDS): Part[] {
    assert(now.time >= now.clock, 'the step is older than the scene');
    assert(script.beats.length > 0, 'she does nothing at all');
    assert(!narrow || is_vector(narrow), 'she stands nowhere');

    return [{ motes: [SNOW] }, stand_aside(now, narrow, script)];
}

export function hang_out(lights: readonly Light[], time: number): Part[] {
    assert(lights.length > 0, 'there is nothing to hang');
    assert(time >= 0, 'time ran backwards');

    return hang_row(lights, time, HOOKS);
}
