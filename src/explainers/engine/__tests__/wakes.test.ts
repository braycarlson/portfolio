import { describe, expect, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { BALL_SIZE, GRAVITY } from '../measures';
import { Pond } from '../pond';
import { at, type Vector } from '../vector';
import { WAKE_MEASURES, type Wake } from '../wakes';

const FRAME = 1 / 240;
const PACE = 8;
const RIM = 0.001;
const SLICES = 2000;
const STRIDE = 0.01;
const TINY = 1e-6;

interface Fall {
    readonly levels: readonly number[];
    readonly pond: Pond;
    readonly wake: Wake;
}

function find_level(wake: Wake, far: number): number {
    assert(wake.hole >= 0, 'the water is open or it is not');
    assert(far > 0, 'the middle has no way round it');

    const levels = Array.from({ length: 72 }, (_, index) => {
        const turn = 2 * Math.PI * index / 72;
        const [x, z] = wake.center;

        return wake.height_at(x + far * Math.cos(turn), z + far * Math.sin(turn));
    });

    const level = levels.reduce((sum, height) => sum + height, 0) / levels.length;
    assert(Number.isFinite(level), 'the water is out of range');

    return level;
}

function find_source(low: number, reach: number): number {
    assert(low < BALL_SIZE, 'the ball never touches the water');
    assert(reach > 0, 'there is no water that near');

    const hole = Math.sqrt(Math.max(0, BALL_SIZE ** 2 - low ** 2));
    const home = Math.sqrt(reach ** 2 - hole ** 2);
    const first = Math.max(0, -low - BALL_SIZE);
    const thick = (BALL_SIZE - low - first) / SLICES;
    let volume = 0;

    for (let slice = 0; slice < SLICES; slice += 1) {
        const depth = first + (slice + 0.5) * thick;
        const taken = Math.PI * Math.max(0, BALL_SIZE ** 2 - (depth + low) ** 2) * thick;
        volume += taken * (1 - depth / Math.hypot(home, depth));
    }

    assert(volume > 0, 'a ball pushes water aside');

    return volume;
}

function find_volume(wake: Wake, reach: number): number {
    assert(wake.reach > 0, 'the water has not moved');
    assert(reach > wake.hole, 'there is no water that near');

    const parts = Math.ceil((reach - wake.hole) / STRIDE);
    const wide = (reach - wake.hole) / parts;
    let volume = 0;

    for (let part = 0; part < parts; part += 1) {
        const far = wake.hole + (part + 0.5) * wide;
        volume += 2 * Math.PI * far * wide * find_level(wake, far);
    }

    assert(Number.isFinite(volume), 'the water is out of range');

    return volume;
}

function sink(low: number, { frame = FRAME, slant = 0 } = {}): Fall {
    assert(low < BALL_SIZE, 'the ball never touches the water');
    assert(frame > 0, 'a fall takes time');
    assert(slant >= 0, 'the ball comes from the left');

    const pond = new Pond();
    const from = [0, BALL_SIZE, 0] as const;
    const levels: number[] = [];
    const wake = pond.wake(from);
    const total = Math.ceil((BALL_SIZE - low) / PACE / FRAME);
    let spot: Vector = from;

    for (let step = 1; step <= total; step += 1) {
        const fall = Math.min(step * PACE * FRAME, BALL_SIZE - low);
        const next = [slant * fall, BALL_SIZE - fall, 0] as const;
        wake.follow(spot, next, BALL_SIZE);
        pond.advance(frame);
        spot = next;

        if (wake.hole === 0) levels.push(wake.height_at(...wake.center));
    }

    return { levels, pond, wake };
}

describe('water that a ball falls into', () => {
    test.each([
        [0.5, 2],
        [0.5, 3.5],
        [0, 1.5],
        [0, 3.5],
        [-0.5, 2],
        [-0.5, 3.5],
        [-1.2, 2],
        [-1.2, 3.5],
    ])('is lifted by a ball at %d as a source there lifts it, up to %d away', (low, reach) => {
        const { wake } = sink(low, { frame: TINY });
        const share = find_volume(wake, reach) / find_source(low, reach);

        expect(Math.abs(share - 1)).toBeLessThan(0.025);
    });

    test('stands highest right at the ball', () => {
        const { wake } = sink(0.1);
        const levels = Array.from({ length: 40 }, (_, index) => {
            return find_level(wake, wake.hole + RIM + 0.05 * index);
        });

        expect(Math.max(...levels)).toBe(Number(levels[0]));
        expect(Number(levels[0])).toBeGreaterThan(0.25);
        expect(Number(levels[39])).toBeLessThan(0.05);
    });

    test('is as steep as its height changes', () => {
        const { pond, wake } = sink(-1.2);
        const last = WAKE_MEASURES.wake_columns - 1;
        const middle: number[] = [];
        const outside: number[] = [];

        for (let step = 0; step < 240; step += 1) {
            pond.advance(FRAME);

            if (step % 40 > 0) continue;

            for (let column = 20; column < last; column += 1) {
                const [near, far] = [column - 1, column + 1].map((place) => ({
                    far: WAKE_MEASURES.wake_far * (place / last) ** 2,
                    height: at(wake.profile, 2 * place),
                }));

                const rise = Number(far?.height) - Number(near?.height);
                const steep = rise / (Number(far?.far) - Number(near?.far));
                const gap = Math.abs(steep - at(wake.profile, 2 * column + 1));
                (Number(near?.far) > 3 ? outside : middle).push(gap);
            }
        }

        expect(Math.max(...middle)).toBeLessThan(0.02);
        expect(Math.max(...outside)).toBeLessThan(0.001);
    });

    test('opens, closes over the ball, jumps up, and comes to rest', () => {
        const { levels: first, pond, wake } = sink(-5);

        const later = Array.from({ length: 6 / FRAME }, () => {
            pond.advance(FRAME);

            return wake.height_at(...wake.center);
        });

        const levels = [...first, ...later];
        const lowest = levels.indexOf(Math.min(...levels));
        const highest = levels.indexOf(Math.max(...levels));

        expect(Number(levels[lowest])).toBeLessThan(-0.4);
        expect(Number(levels[highest])).toBeGreaterThan(0.25);
        expect(highest).toBeGreaterThan(lowest);
        expect((highest - lowest) * FRAME).toBeLessThan(1);
        expect(Math.abs(Number(levels.at(-1)))).toBeLessThan(0.01);
    });

    test('throws its first drop up once, when the middle comes up fastest', () => {
        const { pond, wake } = sink(-1.2);
        const spurts: number[] = [];

        for (let clock = 0; clock < 5; clock += FRAME) {
            pond.advance(FRAME);

            if (wake.spurt > 0) spurts.push(wake.spurt);
        }

        expect(spurts).toHaveLength(1);
        expect(Number(spurts[0])).toBeGreaterThan(3);
    });

    test('is pushed ahead of a slanting ball without any more water', () => {
        const straight = sink(0);
        const slanted = sink(0, { slant: 1 });
        const [x, z] = slanted.wake.center;
        const far = slanted.wake.hole + 0.1;

        const ahead = slanted.wake.height_at(x + far, z);
        const behind = slanted.wake.height_at(x - far, z);
        const share = find_volume(slanted.wake, 8) / find_volume(straight.wake, 8);

        expect(ahead).toBeGreaterThan(1.5 * behind);
        expect(behind).toBeGreaterThan(0);
        expect(Math.abs(share - 1)).toBeLessThan(1e-6);
    });

    test.each([4, 5, 6])('sends its waves past %d when deep water would', (far) => {
        const { pond, wake } = sink(-1.2, { frame: TINY });
        const turns: number[] = [];
        let before = find_level(wake, far);

        for (let clock = FRAME; clock < 4; clock += FRAME) {
            pond.advance(FRAME);

            const level = find_level(wake, far);
            const crosses = Math.sign(level) !== Math.sign(before);
            before = level;

            if (crosses) turns.push(GRAVITY * clock ** 2 / (4 * far) / Math.PI);
        }

        const gaps = turns.slice(0, 5).map((turn, index) => Math.abs(turn - index - 0.5));

        expect(gaps).toHaveLength(5);
        expect(Math.max(...gaps)).toBeLessThan(0.25);
    });

    test('is still when something is only put down in it', () => {
        const pond = new Pond();
        const wake = pond.wake([0, 0, 0]);
        wake.follow([0, 0, 0], [0, 0, 0], BALL_SIZE);
        pond.advance(FRAME);

        expect(Math.abs(find_volume(wake, 8))).toBeLessThan(TINY);
        expect(wake.surge).toBe(0);
    });
});
