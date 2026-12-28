import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { find_things, pan_to, read_number, type Seen } from '../seen';
import { strike, type Flow, type Strike } from '../strikes';

const GUST = 4;
const LEAN_MOST = 6;
const LEAVES = 22;
const LULL = 0.45;
const POUR = 0.042;
const SETTLED = 3;
const STREAK = 10;

export class Gusts {
    private blows = false;

    public follow(seen: Seen): Strike[] {
        assert(seen.now.clock >= 0, 'the step has not begun');
        assert(GUST > SETTLED, 'a gust ends before it begins');

        const lean = find_lean(seen);
        const begins = !this.blows && lean >= GUST;
        this.blows = lean >= (this.blows ? SETTLED : GUST);
        assert(!begins || this.blows, 'the gust is over at once');

        return begins ? [strike('gust', 0)] : [];
    }

    public forget(): void {
        this.blows = false;
    }
}

export function find_rain({ moment }: Seen): number {
    assert(moment.sprites.length > 0, 'nobody is there');

    const drops = moment.motes.find(({ long = 0 }) => long > STREAK);
    const share = drops ? clamp(drops.tint[3] / POUR, 0, 1) : 0;
    assert(share >= 0, 'it cannot rain less than nothing');
    assert(share <= 1, 'it cannot rain more than that');

    return share;
}

export function hear_fire(seen: Seen): Flow {
    assert(seen.now.clock >= 0, 'the step has not begun');

    const flame = find_things(seen, 'props', 'fire-')[0];
    const pan = flame ? pan_to(seen, flame.sprite.place[0]) : 0;
    assert(Math.abs(pan) <= 1, 'the fire is outside of the picture');

    return { level: flame ? 1 : 0, name: 'fire', pan };
}

export function hear_rain(seen: Seen): Flow {
    assert(seen.now.clock >= 0, 'the step has not begun');

    const level = Math.sqrt(find_rain(seen));
    assert(level <= 1, 'it cannot rain more than that');

    return { level, name: 'rain', pan: 0 };
}

export function hear_wind(seen: Seen): Flow {
    assert(seen.now.clock >= 0, 'the step has not begun');

    const leaves = find_things(seen, 'storm', 'leaf-').length;
    assert(leaves <= LEAVES, 'there are more leaves than the wind took');

    const level = leaves / LEAVES * (LULL + (1 - LULL) * find_lean(seen) / LEAN_MOST);

    return { level: clamp(level, 0, 1), name: 'wind', pan: 0 };
}

function find_lean(seen: Seen): number {
    assert(seen.now.clock >= 0, 'the step has not begun');

    const leans = find_things(seen, 'storm', 'lantern-').map(({ name }) => read_number(name));
    const lean = leans.reduce((sum, value) => sum + value, 0) / Math.max(leans.length, 1);
    assert(lean <= LEAN_MOST, 'the wind tears the lanterns off');

    return lean;
}
