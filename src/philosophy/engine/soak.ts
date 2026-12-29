import { assert } from '@/assert';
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
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(Number.isFinite(spot[0] + spot[1]), 'the position of the drop is not finite');
        assert(pond !== null, 'the pond is null');
        assert(typeof random === 'function', 'the random source is not a function');

        const chance = DRIPS_PER_SECOND * this.damp ** 3 * elapsed;

        if (random() >= chance) return;

        pond.cues.add('drop', [spot[0], 0, spot[1]], DRIP_FORCE);
        pond.ripple(spot[0], spot[1], DRIP_SIZE, DRIP_STRENGTH);
    }

    public dry(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        this.damp = ease(this.damp, 0, DRY_RATE, elapsed);
    }

    public reset(under: boolean): void {
        assert(typeof under === 'boolean', 'the underwater flag is not a boolean');

        this.damp = under ? 1 : 0;
    }
}
