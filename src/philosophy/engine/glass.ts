import { assert } from '@/assert';
import { smooth } from './easing';
import { MEASURES } from './measures';
import { Pieces, type Scenery } from './pieces';
import { create_random, type Random } from './random';
import { Soak } from './soak';
import type { Pond } from './pond';

const CLOCK_WHOLE = -1;
const DAMP_MIN = 0.05;
const DOWN_SECONDS = 1.35;
const FLOW_SPEED = 5;
const MOVED_MIN = 0.002;
const POSE_STEPS = 24;
const SEED = 23;
const SUNK_FAR = 3.5;
const SUNK_LIT = 0.03;
const UP_SECONDS = 1.9;

export class Glass {
    private lift: number | null = null;
    private random: Random = create_random(SEED);

    public clock = CLOCK_WHOLE;
    public readonly pieces: Pieces;
    public readonly soak = new Soak();

    constructor() {
        this.pieces = new Pieces(this.random);
    }

    private stir(moved: number, pond: Pond): void {
        assert(moved >= 0, 'the distance moved by the plinth is negative');
        assert(pond !== null, 'the pond is null');

        if (moved <= MOVED_MIN) return;

        const [x, , z] = MEASURES.glass_center;
        const turn = 2 * Math.PI * this.random();
        const reach = MEASURES.plinth_half + 0.1;
        const strength = -Math.min(moved * 0.8, 0.045);
        pond.ripple(x + reach * Math.cos(turn), z + reach * Math.sin(turn), 0.42, strength);
    }

    private trickle(elapsed: number, pond: Pond): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(pond !== null, 'the pond is null');

        if (this.soak.damp < DAMP_MIN) return;

        const [x, , z] = MEASURES.glass_center;
        const turn = 2 * Math.PI * this.random();
        const reach = MEASURES.plinth_half + 0.12;
        const spot = [x + reach * Math.cos(turn), z + reach * Math.sin(turn)] as const;
        this.soak.drip(elapsed, spot, pond, this.random);
    }

    public get lit(): boolean {
        return this.whole ? this.sunk < SUNK_LIT : false;
    }

    public get sunk(): number {
        const lift = this.lift ?? 0;
        const down = smooth(0, DOWN_SECONDS, lift);
        const up = smooth(DOWN_SECONDS, DOWN_SECONDS + UP_SECONDS, lift);
        const sunk = SUNK_FAR * (down - up);
        assert(sunk >= 0, 'the sinking depth of the plinth is negative');

        return sunk;
    }

    public get whole(): boolean {
        return this.clock < 0;
    }

    public advance(elapsed: number, scenery: Scenery): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(Number.isFinite(scenery.top), 'the top of the plinth is not finite');

        if (!this.whole) {
            this.clock += elapsed;
            this.pieces.advance(elapsed, scenery);
        }

        this.soak.dry(elapsed);

        if (this.lift === null) {
            this.trickle(elapsed, scenery.pond);

            return;
        }

        const before = this.sunk;
        this.lift += elapsed;

        const moved = Math.abs(this.sunk - before);
        const force = elapsed > 0 ? moved / elapsed / FLOW_SPEED : 0;
        scenery.pond.cues.flow('grind', force);
        scenery.pond.cues.flow('stream', force);
        this.stir(moved, scenery.pond);

        if (!this.whole) {
            if (this.lift >= DOWN_SECONDS) {
                this.clock = CLOCK_WHOLE;
                this.soak.reset(true);
            }
        }

        if (this.lift >= DOWN_SECONDS + UP_SECONDS) this.lift = null;
    }

    public mend(settle = 0): number {
        assert(settle >= 0, 'the settle time is negative');

        if (this.whole) return 0;

        this.lift ??= -settle;
        const wait = DOWN_SECONDS - this.lift;
        assert(wait >= 0, 'the wait time is negative');

        return wait;
    }

    public pose(clock: number, scenery: Scenery): void {
        assert(clock > 0, 'the time since the break is not positive');
        assert(Number.isFinite(scenery.top), 'the top of the plinth is not finite');

        this.reset();
        this.shatter();

        for (let step = 0; step < POSE_STEPS; step += 1) this.advance(clock / POSE_STEPS, scenery);
    }

    public reset(): void {
        this.clock = CLOCK_WHOLE;
        this.lift = null;
        this.soak.reset(false);
    }

    public shatter(): void {
        assert(this.whole, 'the glass is already broken');
        assert(this.lift === null, 'the plinth is still moving');

        this.clock = 0;
        this.pieces.scatter(this.random);
    }
}
