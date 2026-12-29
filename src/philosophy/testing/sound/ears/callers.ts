import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import { DOOR } from '../../sets/yard';
import { find_things, pan_to, type Seen } from '../seen';
import { strike, type Strike } from '../strikes';
import { find_beetles } from './beetles';

const BACK = 0.6;
const CROWDED = 2;
const NEAR = 60;
const PAUSES: readonly number[] = Object.freeze([0.31, 0.52, 0.38, 0.64, 0.45]);
const SHAKES = 0.6;
const WEDGED: Pair = Object.freeze([11, 15] as const);

export class Callers {
    private far = -Infinity;
    private near = Infinity;
    private presses = true;
    private pushed = -Infinity;
    private pushes = 0;

    public follow(seen: Seen): Strike[] {
        assert(seen.now.clock >= 0, 'the step time is negative');

        const x = find_caller(seen);

        if (x === null) this.leave();

        return [...x === null ? [] : this.press(seen, x), ...this.squeeze(seen)];
    }

    public forget(): void {
        this.leave();
        this.pushed = -Infinity;
        this.pushes = 0;
    }

    private leave(): void {
        this.far = -Infinity;
        this.near = Infinity;
        this.presses = true;
    }

    private press(seen: Seen, x: number): Strike[] {
        assert(seen.now.clock >= 0, 'the step time is negative');
        assert(Number.isFinite(x), 'the x coordinate of the beetle is not finite');

        this.far = Math.max(this.far, x);
        this.near = Math.min(this.near, x);

        const way = this.presses ? this.far - x : x - this.near;

        if (way <= BACK) return [];

        this.far = x;
        this.near = x;
        this.presses = !this.presses;

        return this.presses ? [] : [strike('bump', pan_to(seen, x))];
    }

    private squeeze(seen: Seen): Strike[] {
        assert(seen.now.time >= seen.now.clock, 'the scene time is less than the step time');
        assert(this.pushes >= 0, 'the number of pushes is negative');

        const { time } = seen.now;

        if (count_wedged(seen) < CROWDED) {
            this.pushed = -Infinity;
            this.pushes = 0;

            return [];
        }

        if (time - this.pushed < at(PAUSES, this.pushes % PAUSES.length)) return [];

        this.pushed = time;
        this.pushes += 1;

        return [strike('bump', pan_to(seen, DOOR[0]), this.pushes === 1 ? 1 : SHAKES)];
    }
}

function count_wedged(seen: Seen): number {
    assert(DOOR[1] > 0, 'the y coordinate of the door is not positive');
    assert(seen.now.clock >= 0, 'the step time is negative');

    if (seen.moment.area !== 'town') return 0;

    return find_beetles(seen).filter(({ sprite: { place: [x, y] } }) => {
        const side = Math.abs(x - DOOR[0]);

        return side > WEDGED[0] && side < WEDGED[1] && y === DOOR[1];
    }).length;
}

function find_caller(seen: Seen): number | null {
    assert(seen.now.clock >= 0, 'the step time is negative');

    const bars = find_things(seen, 'mountains', 'bars')[0];

    if (!bars) return null;

    const [gate, , deep] = bars.sprite.place;
    assert(Number.isFinite(gate + deep), 'the position of the bars is not finite');

    const caller = find_beetles(seen).find(({ sprite: { place: [x, , z] } }) => (
        Math.abs(x - gate) < NEAR && z > deep
    ));

    return caller?.sprite.place[0] ?? null;
}
