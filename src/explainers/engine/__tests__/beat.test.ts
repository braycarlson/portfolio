import { describe, expect, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { BALL_SIZE } from '../measures';
import { count_from, create_row } from '../path';
import { at } from '../vector';
import { BEAT_SECONDS, World } from '../world';

const DELAYS = Object.freeze([0.1, 1.33, 2.71, 4.05]);
const FRAME = 1 / 60;
const LOUD = 0.5;
const STONES = 16;
const STRAY_MAX = 0.02;

function create_world(): World {
    const world = new World();
    world.stones.arrange(create_row(0, 0, STONES));
    world.stones.finish();
    assert(world.stones.total === STONES, 'a stone is missing');

    return world;
}

function find_stray(seconds: number, beat: number): number {
    assert(seconds >= 0, 'time starts at zero');
    assert(beat > 0, 'a beat takes time');

    return seconds - Math.round(seconds / beat) * beat;
}

function listen(world: World, seconds: number): readonly number[] {
    assert(seconds > 0, 'nothing is heard in no time');
    assert(world.movers.length > 0, 'nobody is there to land');

    const landings: number[] = [];

    for (let clock = 0; clock < seconds; clock += FRAME) {
        world.advance(FRAME);
        const { cues } = world.pond.cues.take();
        const loud = cues.filter(({ force, kind }) => (kind === 'stone' ? force > LOUD : false));
        landings.push(...loud.map(({ late }) => clock + FRAME - late));
    }

    return landings;
}

function send_all(sends: 'send' | 'send_in_time'): readonly number[] {
    assert(sends.length > 0, 'a ball is sent one way or the other');

    const world = create_world();

    return DELAYS.map((delay) => {
        const ball = world.spare();
        const hops = world.hops(ball, count_from(0, 2), { seconds: BEAT_SECONDS });
        world[sends](ball, delay, [...world.enter(ball, 0), ...hops]);

        return ball.remaining;
    });
}

describe('a ball that hops in time', () => {
    const world = create_world();
    const ball = world.spare();
    const plan = { seconds: BEAT_SECONDS };
    ball.rest_on(world.stones.ground(0), BALL_SIZE);
    ball.follow(world.hops(ball, count_from(0, STONES - 1), plan));
    const landings = listen(world, STONES * BEAT_SECONDS + 0.5);
    const strays = landings.map((landing, index) => landing - (index + 1) * BEAT_SECONDS);

    test('comes down on every beat and never drifts away from it', () => {
        expect(landings).toHaveLength(STONES - 1);
        expect(Math.max(...strays.map(Math.abs))).toBeLessThan(STRAY_MAX);
        expect(at(strays, STONES - 2)).toBeCloseTo(0, 6);
    });

    test('is a little early or late, the way a player is', () => {
        expect(Math.max(...strays)).toBeGreaterThan(0.002);
        expect(Math.min(...strays)).toBeLessThan(-0.002);
        expect(new Set(strays.map((stray) => stray.toFixed(4))).size).toBeGreaterThan(STONES / 2);
    });

    test('hops at the pace of a ball that nobody hurries', () => {
        const free = create_world();
        const other = free.spare();
        other.rest_on(free.stones.ground(0), BALL_SIZE);
        other.follow(free.hops(other, count_from(0, STONES - 1)));
        const times = listen(free, STONES * BEAT_SECONDS + 1);

        expect(times).toHaveLength(STONES - 1);
        expect(at(times, STONES - 2) / (STONES - 1)).toBeCloseTo(BEAT_SECONDS, 1);
    });
});

describe('balls that are sent in time', () => {
    test('share one beat, whenever each of them is asked to go', () => {
        const world = create_world();

        for (const delay of DELAYS) {
            const ball = world.spare();
            const hops = world.hops(ball, count_from(0, 9), { seconds: BEAT_SECONDS });
            world.send_in_time(ball, delay, [...world.enter(ball, 0), ...hops]);
        }

        const landings = listen(world, 10);
        const strays = landings.map((landing) => find_stray(landing, BEAT_SECONDS / 2));

        expect(landings.length).toBeGreaterThanOrEqual(9 * DELAYS.length);
        expect(Math.max(...strays.map(Math.abs))).toBeLessThan(STRAY_MAX);
    });

    test('never go early, and wait for less than half a beat', () => {
        const asked = send_all('send');
        const waits = send_all('send_in_time').map((seconds, index) => seconds - at(asked, index));

        expect(Math.min(...waits)).toBeGreaterThan(-1e-9);
        expect(Math.max(...waits)).toBeLessThan(BEAT_SECONDS / 2);
        expect(Math.max(...waits)).toBeGreaterThan(0.01);
    });
});
