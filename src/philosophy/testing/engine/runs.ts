import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';
import { count_seconds, find_speed } from './actors';
import { find_film, SHEETS, type Film, type SheetName } from './sheets';

const CLOSE = 1e-6;
const RAMP = 0.4;
const SLIP = 1.5;

export interface Leg {
    readonly film: string;
    readonly long: number;
    readonly rate: number;
}

export interface Run {
    readonly long: number;
    readonly phase: number;
    readonly ramps: Pair;
    readonly speed: number;
    readonly stretch: number;
}

export function count_run({ long, ramps: [first, last], speed }: Run): number {
    assert(long >= 0, 'the length of the run is negative');
    assert(first + last <= long + CLOSE, 'the ramps are longer than the run');
    assert(speed > 0, 'the speed of the run is not positive');

    return (long + first + last) / speed;
}

export function find_passed(run: Run, since: number): number {
    assert(run.speed > 0, 'the speed of the run is not positive');
    assert(since >= 0, 'the elapsed time is negative');

    const { long, ramps: [first, last], speed } = run;
    const even = since * speed;
    const left = Math.max(count_run(run) - since, 0) * speed;

    const passed = even < first * 2
        ? even ** 2 / (first * 4)
        : left < last * 2 ? long - left ** 2 / (last * 4) : Math.min(even - first, long);

    assert(passed <= long, 'the covered distance exceeds the length of the run');

    return passed;
}

export function find_since(run: Run, passed: number): number {
    assert(run.speed > 0, 'the speed of the run is not positive');
    assert(passed >= 0, 'the covered distance is negative');
    assert(passed <= run.long, 'the covered distance exceeds the length of the run');

    const { long, ramps: [first, last], speed } = run;
    const left = long - passed;

    const even = passed < first
        ? 2 * Math.sqrt(passed * first)
        : left < last ? long + first + last - 2 * Math.sqrt(left * last) : passed + first;

    assert(even >= 0, 'the distance at constant speed is negative');

    return even / speed;
}

export function name_stop(sheet: SheetName, name: string, way: number): string {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(name.length > 0, 'the film name is empty');
    assert(Number.isFinite(way), 'the distance is not finite');

    const film = find_film(sheet, name);
    const share = way / film.stride - Math.floor(way / film.stride);
    const aways = find_rests(film).map((rest) => Math.abs((share - rest + 1.5) % 1 - 0.5));

    return `${name}_${aways.indexOf(Math.min(...aways))}`;
}

export function plan_runs(sheet: SheetName, legs: readonly Leg[], rested: boolean): Run[] {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(legs.length > 0, 'the list of legs is empty');
    assert(legs.every(({ rate }) => rate > 0), 'the playback rate of a leg is not positive');

    const { phase, stretch } = find_steps(sheet, legs, rested);

    return legs.map(({ film, long, rate }, index): Run => {
        const top = find_speed(sheet, film) * rate;
        const before = count_steps(sheet, legs.slice(0, index)) * stretch + phase;
        const ends = [rested && index === 0, index === legs.length - 1].map(Number);
        const share = long / Math.max(at(ends, 0) + at(ends, 1), CLOSE);
        const speed = Math.min(top, Math.sqrt(2 * share * top / RAMP));
        const ramp = Math.min(speed ** 2 / top * RAMP / 2, share);

        return {
            long,
            phase: (before - Math.floor(before)) * find_film(sheet, film).stride,
            ramps: [at(ends, 0) * ramp, at(ends, 1) * ramp],
            speed,
            stretch,
        };
    });
}

function count_steps(sheet: SheetName, legs: readonly Leg[]): number {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(legs.every(({ long }) => long >= 0), 'the length of a leg is negative');

    return legs.reduce((sum, { film, long }) => sum + long / find_film(sheet, film).stride, 0);
}

function find_rests(film: Film): number[] {
    assert(film.seconds.length > 0, 'the film has no frame durations');
    assert(film.stride > 0, 'the stride of the film is not positive');

    const { rest = [], seconds } = film;
    assert(rest.length > 0, 'the film has no rest frames');

    const whole = count_seconds(film, [0, seconds.length]);

    const shares = rest.map((picture) => (
        (count_seconds(film, [0, picture]) + at(seconds, picture) / 2) / whole
    ));

    assert(shares.every((share) => share < 1), 'a rest frame is not before the end of the film');

    return shares;
}

function find_steps(
    sheet: SheetName,
    legs: readonly Leg[],
    rested: boolean,
): { phase: number; stretch: number } {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(legs.length > 0, 'the list of legs is empty');
    assert(typeof rested === 'boolean', 'the rested flag is not a boolean');

    const films = legs.map(({ film }) => find_film(sheet, film));
    const steps = count_steps(sheet, legs);

    const ways = find_rests(at(films, 0)).flatMap((start) => (
        find_rests(at(films, films.length - 1)).map((stop) => ({
            start,
            wanted: Math.round(steps - stop + start) + stop - start,
        }))
    ));

    const { start, wanted } = ways.reduce((best, way) => (
        Math.abs(way.wanted - steps) < Math.abs(best.wanted - steps) ? way : best
    ));

    if (!rested) return { phase: start + wanted - steps, stretch: 1 };

    const give = Math.min(...films.map(({ stride }) => SLIP * 2 / stride));
    const stretch = clamp(wanted / steps, 1 - give, 1 + give);

    return { phase: start - (steps * stretch - wanted) / 2, stretch };
}
