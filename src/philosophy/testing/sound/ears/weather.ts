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
        assert(seen.now.clock >= 0, 'the step time is negative');
        assert(GUST > SETTLED, 'the start threshold of a gust is not above its end threshold');

        const lean = find_lean(seen);
        const begins = !this.blows && lean >= GUST;
        this.blows = lean >= (this.blows ? SETTLED : GUST);
        assert(!begins || this.blows, 'the gust flag is not set at the start of the gust');

        return begins ? [strike('gust', 0)] : [];
    }

    public forget(): void {
        this.blows = false;
    }
}

export function find_rain({ moment }: Seen): number {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');

    const drops = moment.motes.find(({ long = 0 }) => long > STREAK);
    const share = drops ? clamp(drops.tint[3] / POUR, 0, 1) : 0;
    assert(share >= 0, 'the strength of the rain is negative');
    assert(share <= 1, 'the strength of the rain is greater than 1');

    return share;
}

export function hear_fire(seen: Seen): Flow {
    assert(seen.now.clock >= 0, 'the step time is negative');

    const flame = find_things(seen, 'props', 'fire-')[0];
    const pan = flame ? pan_to(seen, flame.sprite.place[0]) : 0;
    assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');

    return { level: flame ? 1 : 0, name: 'fire', pan };
}

export function hear_rain(seen: Seen): Flow {
    assert(seen.now.clock >= 0, 'the step time is negative');

    const level = Math.sqrt(find_rain(seen));
    assert(level <= 1, 'the level of the rain is greater than 1');

    return { level, name: 'rain', pan: 0 };
}

export function hear_wind(seen: Seen): Flow {
    assert(seen.now.clock >= 0, 'the step time is negative');

    const leaves = find_things(seen, 'storm', 'leaf-').length;
    assert(leaves <= LEAVES, 'the number of leaves exceeds the maximum');

    const level = leaves / LEAVES * (LULL + (1 - LULL) * find_lean(seen) / LEAN_MOST);

    return { level: clamp(level, 0, 1), name: 'wind', pan: 0 };
}

function find_lean(seen: Seen): number {
    assert(seen.now.clock >= 0, 'the step time is negative');

    const leans = find_things(seen, 'storm', 'lantern-').map(({ name }) => read_number(name));
    const lean = leans.reduce((sum, value) => sum + value, 0) / Math.max(leans.length, 1);
    assert(lean <= LEAN_MOST, 'the average lean of the lanterns exceeds the maximum');

    return lean;
}
