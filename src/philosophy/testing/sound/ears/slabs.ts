import { assert } from '@/assert';
import { find_things, pan_to, type Seen, type Thing } from '../seen';
import { strike, type Strike } from '../strikes';

const FAR = 100;
const RESTS = 0.05;

export class Slabs {
    private rested = 0;
    private way = 0;

    public follow(after: Seen, before: Seen): Strike[] {
        assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
        assert(after.now.time >= before.now.time, 'the scene time decreases');

        const moved = Math.max(0, ...find_slabs(after).map((slab) => find_way(slab, before)));
        this.rested = moved > 0 ? 0 : this.rested + after.now.time - before.now.time;
        this.way += moved;

        if (this.way < FAR) return [];
        if (this.rested < RESTS) return [];

        this.forget();

        return find_slabs(after).slice(0, 1).map(({ sprite: { place } }) => (
            strike('stone', pan_to(after, place[0]))
        ));
    }

    public forget(): void {
        this.rested = 0;
        this.way = 0;
    }
}

export function find_slabs(seen: Seen): Thing[] {
    assert(seen.now.clock >= 0, 'the step time is negative');

    const bars = find_things(seen, 'mountains', 'bars');
    const gratings = find_things(seen, 'mountains', 'grating');
    assert(bars.length < 3, 'there are more than 2 bar sprites');
    assert(gratings.length < 2, 'there is more than 1 grating sprite');

    return [...bars, ...gratings];
}

export function find_way({ name, sprite: { place } }: Thing, before: Seen): number {
    assert(name.length > 0, 'the slab name is empty');
    assert(place.every(Number.isFinite), 'the position of the slab is not finite');
    assert(before.now.clock >= 0, 'the step time is negative');

    const old = find_slabs(before).find((slab) => slab.name === name);
    const way = old ? Math.abs(place[1] - old.sprite.place[1]) : 0;
    assert(Number.isFinite(way), 'the distance covered by the slab is not finite');

    return way;
}
