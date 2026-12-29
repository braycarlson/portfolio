import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Pair } from '@/philosophy/engine/vector';
import type { Moment } from '../engine/moment';
import type { Now } from '../engine/watch';
import {
    find_skitter,
    find_swarm,
    hear_catches,
    watch_flight,
    watch_run,
    type Scurry,
} from './ears/beetles';
import { Callers } from './ears/callers';
import { Calls } from './ears/calls';
import { Clock } from './ears/clock';
import { hear_hands } from './ears/hands';
import { gather_alike, Lanterns } from './ears/lanterns';
import { hear_paws, hear_steps, Purrs } from './ears/party';
import { Slabs } from './ears/slabs';
import {
    Bottle,
    hear_arrivals,
    hear_bells,
    hear_landings,
    hear_lights,
    hear_scraps,
    hear_smoke,
    hear_windows,
    watch_glides,
} from './ears/things';
import { hear_runners, Trails, watch_shimmer } from './ears/trails';
import { Gusts, hear_fire, hear_rain, hear_wind } from './ears/weather';
import { read_seen, type Seen } from './seen';
import type { Flow, FlowName, Strike, StrikeName } from './strikes';

const BEGUN = 0.06;
const CALM = 0.6;
const CALMS: Pair = Object.freeze([25, 80] as const);
const CHORD = 3;
const COOLS = 4;
const CROWD = 6;
const FADE = 0.14;
const FAINT = 0.02;
const FIRST = 0.1;
const QUIET = 0.12;
const TOGETHER = 0.15;

const CROWDS: Readonly<Partial<Record<StrikeName, number>>> = Object.freeze({
    'catch': 4,
    'light': 4,
    'paw': 40,
    'paw-snow': 40,
    'paw-wood': 40,
    'red': 2,
    'step': 40,
    'step-wood': 40,
    'tick': 5,
    'window': 5,
});

const FULL = Object.freeze({
    bridge: 9,
    grind: 120,
    shimmer: 3,
    slide: 90,
    toy: 12,
});

const PAUSES: Readonly<Partial<Record<StrikeName, number>>> = Object.freeze({
    bells: 1.3,
    bump: 0.2,
    flap: 0.25,
    flicker: 0.12,
    gust: 1.2,
    jam: 2,
    out: 0.15,
    paper: 0.3,
    red: 0.3,
    smoke: 0.15,
    write: 1.9,
});

export interface Heard {
    readonly flows: readonly Flow[];
    readonly strikes: readonly Strike[];
}

interface Crowd {
    readonly heat: number;
    readonly time: number;
}

interface Motion {
    readonly pan: number;
    readonly rate: number;
}

type Glider = 'bridge' | 'grind' | 'slide' | 'toy';

const GLIDERS: readonly Glider[] = Object.freeze(['bridge', 'grind', 'slide', 'toy']);

export class Observer {
    private before: Seen | null = null;
    private readonly bottle = new Bottle();
    private readonly callers = new Callers();
    private readonly calls = new Calls();
    private readonly clock = new Clock();
    private readonly crowds = new Map<StrikeName, Crowd>();
    private readonly gusts = new Gusts();
    private readonly lanterns = new Lanterns();
    private readonly motions = new Map<FlowName, Motion>();
    private readonly purrs = new Purrs();
    private readonly slabs = new Slabs();
    private stayed = 0;
    private readonly struck = new Map<StrikeName, readonly number[]>();
    private readonly trails = new Trails();

    public follow(moment: Moment, now: Now): Heard {
        assert(moment.sprites.length > 0, 'the list of sprites is empty');
        assert(now.clock >= 0, 'the step time is negative');
        assert(now.time >= now.clock, 'the scene time is less than the step time');

        const { before } = this;
        const seen = read_seen(moment, now);
        this.before = seen;

        if (before === null) return this.adopt(seen);
        if (before.now.step !== now.step) return this.turn(seen, before);
        if (now.clock < before.now.clock) return this.adopt(seen);

        this.stayed += now.clock - before.now.clock;

        return { flows: this.flow(seen, before), strikes: this.strike(seen, before) };
    }

    private adopt(seen: Seen): Heard {
        assert(seen.now.clock >= 0, 'the step time is negative');

        this.forget();
        this.lanterns.adopt(seen);
        assert(this.struck.size === 0, 'the map of strikes is not empty');

        return { flows: this.flow(seen, seen), strikes: [] };
    }

    private flow(after: Seen, before: Seen): Flow[] {
        assert(after.now.clock >= before.now.clock, 'the step time decreases');
        assert(FAINT > 0, 'the silence threshold is not positive');

        const elapsed = after.now.clock - before.now.clock;
        const flight = watch_flight(after);
        const run = this.settle('skitter', watch_run(after, before), elapsed);
        const shimmer = this.settle('shimmer', watch_shimmer(after, before), elapsed);

        const flows: Flow[] = [
            this.clock.wind(after),
            this.purrs.follow(after),
            { level: find_skitter(run.rate), name: 'skitter', pan: run.pan },
            { level: find_swarm(run.rate), name: 'swarm', pan: run.pan },
            { level: find_level('shimmer', shimmer.rate), name: 'shimmer', pan: shimmer.pan },
            { level: Math.min(flight.count, 1), name: 'wings', pan: flight.pan },
            ...this.glide(after, before),
        ];

        const calm = this.read_calm();
        const calmed = flows.map((flow) => ({ ...flow, level: flow.level * calm }));

        return [...calmed, hear_fire(after), hear_rain(after), hear_wind(after)]
            .map((flow) => (flow.level < FAINT ? { ...flow, level: 0 } : flow));
    }

    private forget(): void {
        this.bottle.forget();
        this.callers.forget();
        this.clock.forget();
        this.crowds.clear();
        this.gusts.forget();
        this.motions.clear();
        this.slabs.forget();
        this.struck.clear();
        this.trails.forget();
    }

    private glide(after: Seen, before: Seen): Flow[] {
        assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
        assert(after.now.clock >= before.now.clock, 'the step time decreases');

        const elapsed = after.now.clock - before.now.clock;
        const glides = watch_glides(after, before);

        return GLIDERS.map((name) => {
            const same = glides.filter((glide) => glide.name === name);
            const most = same.reduce((one, other) => (other.way > one.way ? other : one));
            const { pan, rate } = this.move(name, most.way, most.pan, elapsed);

            return { level: find_level(name, rate), name, pan };
        });
    }

    private move(name: FlowName, way: number, pan: number, elapsed: number): Motion {
        assert(name.length > 0, 'the sound name is empty');
        assert(way >= 0, 'the distance is negative');
        assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');
        assert(elapsed >= 0, 'the elapsed time is negative');

        const { pan: from, rate } = this.motions.get(name) ?? { pan, rate: 0 };
        const left = Math.exp(-elapsed / FADE);

        const motion = {
            pan: way > 0 ? mix(pan, from, left) : from,
            rate: rate * left + way / FADE,
        };

        this.motions.set(name, motion);

        return motion;
    }

    private read_calm(): number {
        assert(this.stayed >= 0, 'the elapsed time of the step is negative');

        const calm = mix(1, CALM, smooth(...CALMS, this.stayed));
        assert(calm > 0, 'the volume factor is not positive');

        return calm;
    }

    private settle(name: FlowName, { count, pan }: Scurry, elapsed: number): Motion {
        assert(name.length > 0, 'the sound name is empty');
        assert(count >= 0, 'the number of moving things is negative');
        assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');
        assert(elapsed >= 0, 'the elapsed time is negative');

        return this.move(name, count * FADE * (1 - Math.exp(-elapsed / FADE)), pan, elapsed);
    }

    private soften(name: StrikeName, time: number): number {
        assert(name.length > 0, 'the sound name is empty');
        assert(time >= 0, 'the time is negative');

        const { heat, time: last } = this.crowds.get(name) ?? { heat: 0, time };
        const warm = heat * Math.exp((last - time) / COOLS) + 1;
        const over = Math.max(0, warm - (CROWDS[name] ?? CROWD));
        this.crowds.set(name, { heat: warm, time });

        const share = Math.max(QUIET, 1 / (1 + over / 2));
        assert(share <= 1, 'the volume factor of the strike is greater than 1');

        return share;
    }

    private strike(after: Seen, before: Seen): Strike[] {
        assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
        assert(after.now.time >= before.now.time, 'the scene time decreases');

        const seen = [
            ...this.lanterns.follow(after),
            ...hear_catches(after, before),
            ...hear_steps(after, before),
            ...hear_hands(after, before),
            ...hear_paws(after, before),
            ...hear_arrivals(after, before),
            ...hear_bells(after, before),
            ...this.bottle.follow(after, before),
            ...this.callers.follow(after),
            ...this.clock.follow(after, before),
            ...hear_landings(after, before),
            ...hear_lights(after, before),
            ...hear_runners(after, before),
            ...hear_scraps(after, before),
            ...hear_smoke(after, before),
            ...this.trails.follow(after, before),
            ...hear_windows(after, before),
            ...this.gusts.follow(after),
            ...this.slabs.follow(after, before),
        ];

        return this.weigh([...seen, ...this.calls.follow(after, seen)], after.now.time);
    }

    private turn(after: Seen, before: Seen): Heard {
        assert(after.now.step !== before.now.step, 'the 2 moments belong to the same step');

        this.stayed = 0;

        if (after.now.clock > BEGUN) return this.adopt(after);

        this.forget();
        assert(after.now.time >= before.now.time, 'the scene time decreases');

        const strikes = this.weigh([
            ...this.lanterns.follow(after),
            ...gather_alike(hear_windows(after, before)),
        ], after.now.time);

        return { flows: this.flow(after, after), strikes };
    }

    private wait(name: StrikeName, time: number): boolean {
        assert(name.length > 0, 'the sound name is empty');
        assert(time >= 0, 'the time is negative');

        const struck = this.struck.get(name) ?? [];
        const first = struck.length === CHORD ? at(struck, 0) : -Infinity;
        const last = struck[struck.length - 1] ?? -Infinity;
        assert(struck.length <= CHORD, 'the number of strike times exceeds the maximum');

        if (time - last < (PAUSES[name] ?? 0)) return false;
        if (time - first < TOGETHER) return false;

        this.struck.set(name, [...struck, time].slice(-CHORD));

        return true;
    }

    private weigh(strikes: readonly Strike[], time: number): Strike[] {
        assert(strikes.every(({ level }) => level > 0), 'the level of a strike is not positive');
        assert(time >= 0, 'the time is negative');

        const calm = this.read_calm();
        assert(calm <= 1, 'the volume factor is greater than 1');

        return strikes
            .filter(({ name }) => this.wait(name, time))
            .map((one) => ({ ...one, level: one.level * calm * this.soften(one.name, time) }));
    }
}

function find_level(name: keyof typeof FULL, rate: number): number {
    assert(name in FULL, 'the sound has no rate for the full level');
    assert(rate >= 0, 'the rate of the movement is negative');

    const level = Math.sqrt(clamp((rate / FULL[name] - FIRST) / (1 - FIRST), 0, 1));
    assert(Number.isFinite(level), 'the level is not finite');

    return level;
}
