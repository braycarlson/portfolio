import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import type { AreaName, Trail } from '../../engine/moment';
import { pan_to, type Seen } from '../seen';
import { strike, type Strike } from '../strikes';

const BELLS: AreaName = 'forest';
const GAP = 0.36;
const GROWS = 0.01;
const LONG_LEAST = 1;
const MARKS: readonly number[] = Object.freeze([170, 54]);
const REDDER = 3;
const RESTS = 0.2;
const SHRINKS = 0.004;
const TRAILS_MOST = 100;
const TUNE: readonly number[] = Object.freeze([0, 2, 4, 1, 3, 5, 2, 4, 0, 3, 1, 5]);

const RUNNERS: readonly Runner[] = Object.freeze([
    { note: 0, tint: [0.3, 1.4, 1.3] },
    { note: 1, tint: [1.6, 0.5, 1.1] },
]);

interface Runner {
    readonly note: number;
    readonly tint: Vector;
}

export interface Shimmer {
    readonly count: number;
    readonly pan: number;
}

export class Trails {
    private began = -Infinity;
    private count = 0;
    private shrank = -Infinity;

    public follow(after: Seen, before: Seen): Strike[] {
        assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

        const [trails, old] = [find_drawn(after), find_drawn(before)];
        assert(trails.length <= TRAILS_MOST, 'the number of trails exceeds the maximum');

        return trails.flatMap((trail, index): Strike[] => {
            const last = old[index];
            const [long, was] = [find_width(trail), last ? find_width(last) : 0];
            const pan = pan_to(after, find_end(trail));
            const begins = long >= LONG_LEAST && (was < LONG_LEAST || long < was / 2);

            if (is_red(trail)) {
                if (begins) return [strike('red', pan)];
                return long < was * (1 - SHRINKS) ? this.shrink(after, pan) : [];
            }

            return begins ? this.begin(after, pan) : [];
        });
    }

    public forget(): void {
        this.began = -Infinity;
        this.count = 0;
        this.shrank = -Infinity;
    }

    private begin({ now }: Seen, pan: number): Strike[] {
        assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');
        assert(now.time >= now.clock, 'the scene time is less than the step time');

        if (now.time - this.began < GAP) return [];

        const note = at(TUNE, this.count % TUNE.length);
        this.began = now.time;
        this.count += 1;

        return [strike('trail', pan, 1, note)];
    }

    private shrink({ now }: Seen, pan: number): Strike[] {
        assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');
        assert(now.time >= now.clock, 'the scene time is less than the step time');

        const rested = now.time - this.shrank > RESTS;
        this.shrank = now.time;

        if (!rested) return [];

        const note = Math.max(0, TUNE.length / 2 - 1 - this.count);
        this.count += 1;

        return [strike('trail', pan, 1, note)];
    }
}

export function hear_runners(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(MARKS.length === 2, 'the number of marks is not 2');

    return RUNNERS.flatMap(({ note, tint }) => {
        const [now, old] = [find_runner(after, tint), find_runner(before, tint)];

        if (!now) return [];

        const end = find_end(now);
        const was = old ? Math.abs(find_end(old)) : Infinity;
        const passed = MARKS.some((mark) => was > mark && Math.abs(end) <= mark);

        return passed ? [strike('window', pan_to(after, end), 1, note)] : [];
    });
}

export function watch_shimmer(after: Seen, before: Seen): Shimmer {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

    const [trails, old] = [find_drawn(after), find_drawn(before)];

    const growing = trails.filter((trail, index) => {
        const last = old[index];

        return last !== undefined && Math.abs(find_end(trail) - find_end(last)) > GROWS;
    });

    const sum = growing.reduce((all, trail) => all + pan_to(after, find_end(trail)), 0);
    const pan = sum / Math.max(growing.length, 1);
    assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');

    return { count: growing.length, pan };
}

function find_drawn({ moment: { area, trails } }: Seen): Trail[] {
    assert(area.length > 0, 'the area name is empty');
    assert(trails.length <= TRAILS_MOST, 'the number of trails exceeds the maximum');

    return area === BELLS ? [] : trails.filter((trail) => !is_runner(trail));
}

function find_end({ points }: Trail): number {
    assert(points.length > 0, 'the trail has no points');

    const end = at(points, points.length - 1)[0];
    assert(Number.isFinite(end), 'the end of the trail is not finite');

    return end;
}

function find_runner({ moment }: Seen, tint: Vector): Trail | undefined {
    assert(tint.length === 3, 'the tint does not have 3 channels');
    assert(moment.trails.length <= TRAILS_MOST, 'the number of trails exceeds the maximum');

    return moment.trails.find((trail) => is_tinted(trail, tint));
}

function find_width({ points }: Trail): number {
    assert(points.length > 0, 'the trail has no points');

    const sides = points.map(([x]) => x);
    const width = Math.max(...sides) - Math.min(...sides);
    assert(width >= 0, 'the width of the trail is negative');

    return width;
}

function is_red({ tint: [red, green, blue] }: Trail): boolean {
    assert(Number.isFinite(red + green + blue), 'the tint of the trail is not finite');
    assert(REDDER > 1, 'the minimum ratio of the red channel is not greater than 1');

    return red > green * REDDER && red > blue * REDDER;
}

function is_runner(trail: Trail): boolean {
    assert(RUNNERS.length === 2, 'the number of runners is not 2');
    assert(trail.tint.length === 3, 'the tint of the trail does not have 3 channels');

    return RUNNERS.some(({ tint }) => is_tinted(trail, tint));
}

function is_tinted({ tint }: Trail, color: Vector): boolean {
    assert(tint.length === color.length, 'the lengths of the tint and the color differ');
    assert(color.every(Number.isFinite), 'a channel of the color is not finite');

    return tint.every((value, axis) => Math.abs(value - at(color, axis)) < 0.01);
}
