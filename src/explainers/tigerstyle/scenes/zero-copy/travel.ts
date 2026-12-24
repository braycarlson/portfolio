import { clamp, ease, mix, smooth, spring, type Sprung } from '@/explainers/engine/easing';
import {
    add,
    distance,
    is_vector,
    scale,
    subtract,
    VECTOR_ZERO,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { survey, walk, type Road } from '../../engine/path';

export const BACK: Vector = Object.freeze([45, 0, -31] as const);
export const FRONT: Vector = Object.freeze([14.6, 0, 3] as const);

const AHEAD_MOST = 3;
const ASIDE_BACK = -5;
const ASIDE_RIGHT = 23.5;
const CALMING = 1.2;
const CLEAR_BACK = -26.5;
const CLEAR_FRONT = 2.4;
const CLOSE = 6;
const DRIFT = 0.5;
const FOLLOWS = 1;
const HEADING_BACK = -118;
const HEADING_FRONT = -92;
const PACE = 5.2;
const PACE_ASIDE = 0.6;
const RADIANS = Math.PI / 180;
const SETTLING = 0.5;
const SHIFTING = 1;
const STEERING = 0.5;
const SWAY = 11;
const SWAY_PACE = 0.5;
const TICK = 1 / 30;
const TURN_LEAST = 7;
const TURN_MOST = 40;
const TURNING = 2;

const AISLE: Road = survey([BACK, [34.5, 0, -20.5], [24, 0, -9], FRONT], 90);
const ROUND: Road = survey([BACK, [45, 0, -13], [38, 0, 1], [26, 0, 6.5], FRONT], 130);

const REST: Trip = Object.freeze({
    calm: 1,
    far: { speed: 0, value: 0 },
    goal: 0,
    heading: HEADING_BACK,
    shift: { speed: VECTOR_ZERO, value: VECTOR_ZERO },
    time: 0,
    turning: 0,
    way: AISLE,
});

export interface Floor {
    readonly heading: number;
    readonly place: Vector;
}

interface Shift {
    readonly speed: Vector;
    readonly value: Vector;
}

interface Trip {
    readonly calm: number;
    readonly far: Sprung;
    readonly goal: number;
    readonly heading: number;
    readonly shift: Shift;
    readonly time: number;
    readonly turning: number;
    readonly way: Road;
}

export class Travel {
    private comes = false;
    private trip = REST;

    public advance(spent: number, comes: boolean): void {
        assert(spent >= 0, 'time ran backwards');
        assert(typeof comes === 'boolean', 'a couple comes closer or goes back');

        this.comes = comes;
        this.trip = move(this.trip, comes, spent);
    }

    public is_aside(): boolean {
        const [x, , z] = read_place(this.trip);
        assert(ASIDE_BACK < FRONT[2], 'the words hang in front of the back of the room');
        assert(ASIDE_RIGHT > FRONT[0], 'the words hang to the left of the way out');

        return x > ASIDE_RIGHT || z < ASIDE_BACK;
    }

    public is_clear(): boolean {
        const [, , z] = read_place(this.trip);
        assert(CLEAR_BACK < CLEAR_FRONT, 'the machines roll in between the two');

        return z < CLEAR_BACK || z > CLEAR_FRONT;
    }

    public is_on_the_way(): boolean {
        const { far, turning } = this.trip;
        assert(Number.isFinite(far.speed + turning), 'a couple moves at some pace');

        if (read_left(this.trip, this.comes) > CLOSE) return true;

        return Math.max(Math.abs(far.speed) * 20, Math.abs(turning)) > 6;
    }

    public read(ahead = 0): Floor {
        assert(ahead >= 0, 'a step is planned, not remembered');
        assert(ahead <= AHEAD_MOST, 'nobody plans that far ahead');

        const ticks = Math.ceil(ahead / TICK);
        let { trip } = this;

        for (let tick = 0; tick < ticks; tick += 1) trip = move(trip, this.comes, ahead / ticks);

        const sways = SWAY * Math.sin(trip.time * SWAY_PACE) * trip.calm;

        return { heading: trip.heading + sways, place: read_place(trip) };
    }

    public read_closeness(): number {
        const place = read_place(this.trip);
        assert(is_vector(place), 'a couple is somewhere');

        return 1 - clamp(distance(place, FRONT) / distance(BACK, FRONT), 0, 1);
    }
}

function change(trip: Trip): Trip {
    assert(trip.way.long > 0, 'the way goes nowhere');
    assert(trip.goal >= 0, 'nobody dances through the wall');

    const comes = trip.way === ROUND;
    const way = comes ? AISLE : ROUND;
    const value = comes ? 0 : way.long;
    const shift = { speed: read_speed(trip), value: subtract(read_place(trip), walk(way, value)) };

    return { ...trip, far: { speed: 0, value }, goal: value, shift, way };
}

function move(before: Trip, comes: boolean, spent: number): Trip {
    assert(before.goal >= 0, 'nobody dances through the wall');
    assert(typeof comes === 'boolean', 'a couple comes closer or goes back');
    assert(spent >= 0, 'time ran backwards');

    const { value } = before.far;
    const ends = comes ? value : before.way.long - value;
    const wrong = before.way === (comes ? ROUND : AISLE);
    const trip = wrong && ends < CLOSE ? change(before) : before;

    const { far, way } = trip;
    const left = read_left(trip, comes);
    const off = wrap(trip.heading - read_way(trip, comes), 180);
    const pace = Math.min(PACE, PACE_ASIDE / Math.max(0.01, Math.abs(Math.sin(off * RADIANS))));
    const goal = clamp(trip.goal + (comes ? pace : -pace) * spent, 0, way.long);
    const steers = clamp(-off * STEERING, -TURN_MOST, TURN_MOST);
    const walks = Math.max(smooth(3, 9, left), smooth(1, 3, Math.abs(far.speed)));
    const wanted = mix(read_turn(trip, comes), steers, walks);
    const turning = ease(trip.turning, wanted, TURNING, spent);
    const rests = !comes && left < CLOSE;

    const after: Trip = {
        calm: ease(trip.calm, rests && Math.abs(turning) < 1 ? 1 : 0, CALMING, spent),
        far: spring(far, goal, FOLLOWS, spent),
        goal,
        heading: trip.heading + turning * spent,
        shift: settle(trip.shift, spent),
        time: trip.time + spent,
        turning,
        way,
    };
    const most = TURN_MOST * spent;
    const bends = clamp(wrap(read_way(after, comes) - read_way(trip, comes), 180), -most, most);

    return { ...after, heading: after.heading + bends };
}

function read_left({ far, way }: Trip, comes: boolean): number {
    assert(Number.isFinite(far.value), 'a couple is somewhere on its way');
    assert(typeof comes === 'boolean', 'a couple comes closer or goes back');
    assert(way.long > 0, 'the way goes nowhere');

    return comes ? way.long - far.value : far.value;
}

function read_place({ far, shift, way }: Trip): Vector {
    assert(Number.isFinite(far.value), 'a couple is somewhere on its way');
    assert(is_vector(shift.value), 'a couple is somewhere');
    assert(way.long > 0, 'the way goes nowhere');

    return add(walk(way, far.value), shift.value);
}

function read_speed({ far, shift, way }: Trip): Vector {
    assert(Number.isFinite(far.speed), 'a couple moves at some pace');
    assert(is_vector(shift.speed), 'a couple moves in some direction');
    assert(way.long > 0, 'the way goes nowhere');

    const along = subtract(walk(way, far.value + 0.5), walk(way, far.value - 0.5));

    return add(scale(along, far.speed), shift.speed);
}

function read_turn({ heading }: Trip, comes: boolean): number {
    assert(Number.isFinite(heading), 'a couple faces somewhere');
    assert(typeof comes === 'boolean', 'a couple comes closer or goes back');

    const away = Math.sin((heading - HEADING_FRONT) / 2 * RADIANS);
    const front = -Math.hypot(TURN_LEAST, TURN_MOST * away);
    const turning = comes ? front : wrap(HEADING_BACK - heading, 180) * SETTLING;
    assert(Math.abs(turning) < 90, 'nobody gets dizzy');

    return turning;
}

function read_way(trip: Trip, comes: boolean): number {
    assert(trip.way.long > 0, 'the way goes nowhere');
    assert(Number.isFinite(trip.far.value), 'a couple is somewhere on its way');
    assert(typeof comes === 'boolean', 'a couple comes closer or goes back');

    const spot = clamp(trip.far.value, 1, trip.way.long - 1);
    const along = subtract(walk(trip.way, spot + 1), walk(trip.way, spot - 1));
    const [x, , z] = add(scale(along, DRIFT / 2), scale(read_speed(trip), comes ? 1 : -1));
    const angle = Math.atan2(x, z) / RADIANS;
    assert(Number.isFinite(angle), 'a way leads somewhere');

    return angle;
}

function settle({ speed, value }: Shift, spent: number): Shift {
    assert(is_vector(speed, value), 'a couple is somewhere');
    assert(spent >= 0, 'time ran backwards');

    const push = add(speed, scale(value, SHIFTING));
    const left = Math.exp(-SHIFTING * spent);

    return {
        speed: scale(subtract(speed, scale(push, SHIFTING * spent)), left),
        value: scale(add(value, scale(push, spent)), left),
    };
}

function wrap(angle: number, round: number): number {
    assert(Number.isFinite(angle), 'an angle is a number');
    assert(round > 0, 'an angle comes round');

    return angle - round * Math.round(angle / round);
}
