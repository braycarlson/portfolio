import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import type { Pair } from '@/philosophy/engine/vector';
import { wrap } from '../../engine/wrap';
import { find_things, pan_to, read_number, type Seen, type Thing } from '../seen';
import { strike, type Flow, type Strike } from '../strikes';

const BACK_SECONDS = 0.45;
const FADE = 0.4;
const FAST: Pair = Object.freeze([6, 11] as const);
const HURRIED = 0.55;
const PLUMB = 6;
const ROUND = 48;

export class Clock {
    private back = -Infinity;
    private pan = 0;
    private rate = 0;

    public follow(after: Seen, before: Seen): Strike[] {
        assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

        const [hand, last] = [after, before].map((seen) => (
            find_things(seen, 'clock', 'minute-')[0]
        ));

        if (!hand) return hear_pendulum(after, before);
        if (!last) return [];

        const elapsed = after.now.time - before.now.time;
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.pan = pan_to(after, hand.sprite.place[0]);

        const turned = wrap(read_dial(hand) - read_dial(last), ROUND);
        const backward = turned > ROUND / 2;
        this.rate = this.rate * Math.exp(-elapsed / FADE) + (backward ? 0 : turned / FADE);

        if (backward) this.back = after.now.time;

        const jams = hear_jam(after, before, this.pan);

        if (backward) return jams;
        if (turned === 0) return jams;
        return this.rate > FAST[0] ? jams : [...jams, strike('tick', this.pan)];
    }

    public forget(): void {
        this.back = -Infinity;
        this.rate = 0;
    }

    public wind({ now }: Seen): Flow {
        assert(now.time >= now.clock, 'the scene time is less than the step time');
        assert(this.rate >= 0, 'the rate of the clock is negative');

        const level = now.time - this.back < BACK_SECONDS
            ? 1
            : HURRIED * smooth(...FAST, this.rate);

        return { level, name: 'rewind', pan: this.pan };
    }
}

function find_swing(name: string): number {
    assert(name.startsWith('short-'), 'the name of the pendulum does not start with short');

    const swing = Math.sign(read_number(name) - PLUMB);
    assert(Number.isInteger(swing), 'the direction of the pendulum is not an integer');

    return swing;
}

function hear_jam(after: Seen, before: Seen, pan: number): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');

    if (find_things(after, 'common', 'teal-startled').length === 0) return [];
    if (find_things(before, 'common', 'teal-startled').length > 0) return [];
    return [strike('jam', pan)];
}

function hear_pendulum(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');

    const [rod, last] = [after, before].map((seen) => find_things(seen, 'clock', 'short-')[0]);

    if (!rod) return [];
    if (!last) return [];

    const [swing, swung] = [find_swing(rod.name), find_swing(last.name)];
    const pan = pan_to(after, rod.sprite.place[0]);
    assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');

    return swing !== swung && swing !== 0 ? [strike('tick', pan)] : [];
}

function read_dial({ name, sprite: { flip = false } }: Thing): number {
    assert(name.startsWith('minute-'), 'the name of the hand does not start with minute');
    assert(typeof flip === 'boolean', 'the flip flag is not a boolean');

    const mark = read_number(name);
    const dial = flip ? ROUND - mark : mark;
    assert(dial <= ROUND, 'the dial position exceeds 1 turn');

    return dial % ROUND;
}
