import { assert } from '@/utils/assert';
import { ease } from './easing';
import type { Pond } from './pond';
import type { Random } from './random';
import type { Pair } from './vector';

const DRIP_FORCE = 0.3;
const DRIP_SIZE = 0.1;
const DRIP_STRENGTH = 0.007;
const DRIPS_PER_SECOND = 18;
const DRY_RATE = 0.34;

export class Soak {
    public damp = 0;

    public drip(elapsed: number, spot: Pair, pond: Pond, random: Random): void {
        assert(elapsed >= 0, 'time ran backwards');
        assert(Number.isFinite(spot[0] + spot[1]), 'a drop falls somewhere');
        assert(pond !== null, 'a drop falls into water');
        assert(typeof random === 'function', 'a drop needs a source of chance');

        const chance = DRIPS_PER_SECOND * this.damp ** 3 * elapsed;

        if (random() >= chance) return;

        pond.cues.add('drop', [spot[0], 0, spot[1]], DRIP_FORCE);
        pond.ripple(spot[0], spot[1], DRIP_SIZE, DRIP_STRENGTH);
    }

    public dry(elapsed: number): void {
        assert(elapsed >= 0, 'time ran backwards');

        this.damp = ease(this.damp, 0, DRY_RATE, elapsed);
    }

    public reset(under: boolean): void {
        assert(typeof under === 'boolean', 'whatever is under water is wet');

        this.damp = under ? 1 : 0;
    }
}
