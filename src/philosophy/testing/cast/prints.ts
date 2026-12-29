import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';
import type { Sprite } from '../engine/moment';
import { find_passed } from '../engine/runs';
import type { Script } from '../engine/script';
import { find_film, find_thing, SHEETS } from '../engine/sheets';
import { find_spot } from './paths';

const HIGH = 0.5;
const STEPS_MOST = 120;

const LANDINGS: Readonly<Record<string, readonly Landing[]>> = Object.freeze({
    trot: [
        { ahead: 36, paw: 'near_front', way: 0 },
        { ahead: -8.5, paw: 'far_hind', way: 2.5 },
        { ahead: 37, paw: 'far_front', way: 33.3 },
        { ahead: -12.5, paw: 'near_hind', way: 35.8 },
    ],
    walk: [
        { ahead: 28, paw: 'near_front', way: 9.5 },
        { ahead: -8.5, paw: 'far_hind', way: 21.5 },
        { ahead: 33.5, paw: 'far_front', way: 33.5 },
        { ahead: -9, paw: 'near_hind', way: 42.5 },
    ],
});

const SOLES = Object.freeze({
    far_front: -36,
    far_hind: -31,
    near_front: -14,
    near_hind: -9,
});

interface Landing {
    readonly ahead: number;
    readonly paw: Paw;
    readonly way: number;
}

type Paw = keyof typeof SOLES;

interface Step extends Landing {
    readonly passed: number;
}

export function follow({ beats, places, runs, sheet, starts }: Script, clock: number): Sprite[] {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(beats.length === runs.length, 'the numbers of beats and runs differ');
    assert(starts.length === places.length, 'the numbers of start times and places differ');
    assert(clock >= 0, 'the step time is negative');

    return runs.flatMap((run, index) => {
        const since = clock - at(starts, index);

        if (run === null) return [];
        if (since < 0) return [];

        const { film } = at(beats, index);
        const [from, to] = [at(places, index), at(places, index + 1)];
        const passed = find_passed(run, since);

        return find_steps(film, find_film(sheet, film).stride, run)
            .filter((step) => step.passed <= passed)
            .map((step) => {
                const share = (step.passed + step.ahead) / run.long;

                return press([mix(from[0], to[0], share), mix(from[1], to[1], share)], step.paw);
            });
    });
}

export function tread(route: readonly Pair[]): Sprite[] {
    assert(route.length > 1, 'the route has fewer than 2 points');

    const [from, to] = [at(route, 0)[0], at(route, route.length - 1)[0]];
    assert(from < to, 'the x range of the route is empty');

    const long = to - from;
    const { stride } = find_film('mamas', 'trot');

    return find_steps('trot', stride, { long, phase: 0, stretch: 1 })
        .filter(({ ahead, passed }) => passed + ahead >= 0 && passed + ahead <= long)
        .map(({ ahead, passed, paw }) => press(find_spot(route, (passed + ahead) / long), paw));
}

function find_steps(
    film: string,
    stride: number,
    { long, phase, stretch }: { long: number; phase: number; stretch: number },
): Step[] {
    assert(film in LANDINGS, 'the film has no paw landings');
    assert(long > 0, 'the length of the run is not positive');
    assert(phase >= 0, 'the phase of the run is negative');
    assert(stride > 0, 'the stride of the film is not positive');
    assert(stretch > 0, 'the stretch factor is not positive');

    const landings = LANDINGS[film] ?? [];
    const count = Math.ceil((phase + long * stretch) / stride) + 1;
    assert(count <= STEPS_MOST, 'the number of strides exceeds the maximum');

    return Array.from({ length: count }, (_, turn) => (
        landings.map((landing): Step => (
            { ...landing, passed: (landing.way + turn * stride - phase) / stretch }
        ))
    )).flat().filter(({ passed }) => passed >= 0 && passed <= long);
}

function press([x, z]: Pair, paw: Paw): Sprite {
    assert(paw in SOLES, 'the name of the paw is unknown');
    assert(Number.isFinite(x), 'the x coordinate of the paw print is not finite');
    assert(Number.isFinite(z), 'the z coordinate of the paw print is not finite');

    return {
        cast: 0,
        frame: find_thing('common', `print-${paw.startsWith('near') ? 0 : 1}`),
        lies: true,
        place: [Math.round(x), HIGH, z + SOLES[paw]],
        sheet: 'common',
    };
}
