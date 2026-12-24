import { bob, clamp, ease, mix, type Sprung } from '@/explainers/engine/easing';
import { MEASURES } from '@/explainers/engine/measures';
import {
    add,
    multiply,
    turn_about,
    turn_vector,
    type Quaternion,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import type { Bound } from '@/explainers/engine/bounds';
import type { Uniforms } from '@/explainers/engine/gpu';
import type { Stones } from '@/explainers/engine/stones';

const CRACK_RATE = 16;
const FALL_SAGGED = 0.16;
const HALF_SIZE: Vector = Object.freeze([
    0.86 * MEASURES.stone_half,
    MEASURES.stone_deep,
    MEASURES.stone_half,
] as const);

const REACH_HEARD = 0.35;
const SAG_RATE = 14;
const SAG_SECONDS = 0.3;
const SETTLE_RATE = 7.5;

const HALVES: readonly Half[] = Object.freeze([
    { apart: 0.16, drop: 0.03, lean: 0.46, side: -1 },
    { apart: 0.22, drop: 0.13, lean: 0.86, side: 1 },
]);

export interface Crack {
    readonly reach: number;
    readonly width: number;
}

interface Half {
    readonly apart: number;
    readonly drop: number;
    readonly lean: number;
    readonly side: number;
}

interface HalfPose {
    readonly spot: Vector;
    readonly turn: Quaternion;
}

export const CRACK_NONE: Crack = Object.freeze({ reach: 0, width: 0 });

export const CRACKS: readonly Crack[] = Object.freeze([
    { reach: 0.46, width: 0.010 },
    { reach: 0.54, width: 0.012 },
    { reach: 0.70, width: 0.016 },
    { reach: 0.86, width: 0.022 },
    { reach: 1.05, width: 0.030 },
]);

function wear_of({ reach }: Crack): number {
    assert(reach >= 0, 'a crack can not be shorter than nothing');

    return clamp((reach - REACH_HEARD) / (1 - REACH_HEARD), 0, 1);
}

export class CrackedStone {
    private clock = 0;
    private crack = CRACK_NONE;
    private fall: Sprung = { speed: 0, value: 0 };
    private goal = CRACK_NONE;
    private readonly index: number;
    private split = false;
    private readonly stones: Stones;

    constructor(stones: Stones, index: number) {
        assert(index < MEASURES.stone_total, 'there is no such stone');
        assert(stones.hidden === index, 'the stone would be drawn twice');

        this.index = index;
        this.stones = stones;
    }

    private get halves(): readonly HalfPose[] {
        const { center, turn } = this.stones.slab(this.index);
        const fallen = this.fall.value;

        return HALVES.map(({ apart, drop, lean, side }) => {
            const beside = side * (MEASURES.stone_half / 2 + apart * fallen);

            return {
                spot: add(center, turn_vector([beside, -drop * fallen, 0], turn)),
                turn: multiply(turn, turn_about([0, 0, 1], side * lean * fallen)),
            };
        });
    }

    public get bounds(): readonly Bound[] {
        return this.halves.map(({ spot, turn }, index) => ({
            airy: false,
            index,
            size: HALF_SIZE,
            spot,
            turn,
        }));
    }

    public get broken(): boolean {
        return this.split;
    }

    public get reach(): number {
        return this.goal.reach;
    }

    public get uniforms(): Uniforms {
        const { index, stones } = this;
        const { reach, width } = this.crack;
        const { halves } = this;
        const glow = this.split ? 0 : stones.glow(index);

        return {
            u_crack: [reach, width, glow, index],
            u_half_turns: halves.flatMap(({ turn }) => turn),
            u_halves: halves.flatMap(({ spot }) => [...spot, 0]),
        };
    }

    public advance(elapsed: number): void {
        assert(elapsed >= 0, 'time ran backwards');

        const share = Math.exp(-CRACK_RATE * elapsed);

        this.crack = {
            reach: mix(this.goal.reach, this.crack.reach, share),
            width: mix(this.goal.width, this.crack.width, share),
        };

        if (!this.split) return;

        this.clock += elapsed;

        if (this.clock < SAG_SECONDS) {
            const value = ease(this.fall.value, FALL_SAGGED, SAG_RATE, elapsed);
            this.fall = { speed: 0, value };
        } else {
            this.fall = bob(this.fall, 1, SETTLE_RATE, elapsed);
        }
    }

    public mend(crack: Crack): void {
        assert(crack.reach >= 0, 'a crack can not be shorter than nothing');

        this.crack = crack;
        this.clock = 0;
        this.fall = { speed: 0, value: 0 };
        this.goal = crack;
        this.split = false;
        this.stones.worn = wear_of(crack);
    }

    public settle(): void {
        this.crack = this.goal;

        if (this.split) this.fall = { speed: 0, value: 1 };
    }

    public snap(): void {
        assert(!this.split, 'a broken stone can not break again');

        this.clock = 0;
        this.goal = { reach: 1.2, width: 0.044 };
        this.split = true;
        this.stones.worn = 1;
    }

    public wear(crack: Crack): void {
        assert(crack.reach >= this.goal.reach, 'a crack never gets shorter');
        assert(!this.split, 'a broken stone has no crack left to grow');

        this.goal = crack;
        this.stones.worn = wear_of(crack);
    }
}
