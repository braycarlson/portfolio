import { assert } from '@/assert';
import { clamp, ease } from './easing';
import { GRAVITY, MEASURES } from './measures';
import { create_shards, SHARD_TOTAL } from './shards';
import {
    add,
    at,
    cross,
    distance,
    dot,
    length,
    normalize,
    QUATERNION_STILL,
    scale,
    subtract,
    turn_by,
    turn_vector,
    VECTOR_UP,
    VECTOR_ZERO,
    type Quaternion,
    type Vector,
} from './vector';
import type { Mover } from './mover';
import type { Pond } from './pond';
import type { Random } from './random';
import type { Lit } from './stones';

export const PIECE_FLOATS = 12;

const AIR_DRAG = 0.5;
const CHIME_KICK = 5;
const CHIME_MIN = 0.12;
const DEPTH_GONE = -1.8;
const DISC_INERTIA_INVERSE = 4;
const DIVE_FORCE = 4;
const GRIP = 0.4;
const LEDGE = 0.15;
const LIE_SPEED = 0.55;
const LIE_STEEP = 0.4;
const REBOUND = 0.24;
const SPIN_KEPT = 0.92;
const STEP_SECONDS = 1 / 90;
const STEPS_MAX = 40;
const SWIM_FALL = -1.25;
const SWIM_RATE = 7;

export interface Scenery {
    readonly cube: Mover;
    readonly pond: Pond;
    readonly shining: readonly Lit[];
    readonly top: number;
}

class Piece {
    private above = 0;
    private lies = false;
    private push: Vector = VECTOR_ZERO;
    private readonly radius: number;
    private spin: Vector = VECTOR_ZERO;
    private wet = false;

    public readonly home: Vector;
    public readonly reach: number;
    public spot: Vector = VECTOR_ZERO;
    public turn: Quaternion = QUATERNION_STILL;

    constructor(home: Vector, reach: number) {
        assert(Math.abs(length(home) - 1) < 0.01, 'the home of the piece is not a unit vector');
        assert(reach > 0, 'the reach of the piece is not positive');

        this.home = home;
        this.radius = 0.8 * MEASURES.glass_radius * Math.sin(reach);
        this.reach = reach;
    }

    private dive(pond: Pond): void {
        assert(!this.wet, 'the piece is already in the water');
        assert(pond !== null, 'the pond is null');

        const [x, , z] = this.spot;
        const force = clamp(-this.push[1] / 6, 0.3, 1.3);
        pond.cues.add('drop', this.spot, DIVE_FORCE * this.radius * force);
        pond.ripple(x, z, 0.12 + 0.6 * this.radius, 0.10 * this.radius * force);
        this.push = scale(this.push, 0.35);
        this.spin = scale(this.spin, 0.3);
        this.wet = true;
    }

    private find_floor({ cube, top }: Scenery): number | null {
        assert(cube.size >= 0, 'the size of the cube is negative');
        assert(Number.isFinite(top), 'the top of the plinth is not finite');

        const [x, y, z] = this.spot;
        const [glass_x, , glass_z] = MEASURES.glass_center;
        const reach = 0.5 * this.radius;
        const aside = Math.max(Math.abs(x - cube.spot[0]), Math.abs(z - cube.spot[2]));
        const above = y > cube.spot[1] ? aside < cube.size + reach : false;
        const lid = cube.spot[1] + cube.size;
        assert(lid >= cube.spot[1], 'the top of the cube is below its center');

        if (cube.size > 0) {
            if (above) return lid;
        }

        if (y < top - LEDGE) return null;

        const off = Math.max(Math.abs(x - glass_x), Math.abs(z - glass_z));

        if (off < MEASURES.plinth_half + reach) return top;

        return null;
    }

    private fly(elapsed: number, scenery: Scenery): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(Number.isFinite(scenery.top), 'the top of the plinth is not finite');

        const [x, y, z] = scale(this.push, Math.exp(-AIR_DRAG * elapsed));
        this.push = [x, y - GRAVITY * elapsed, z];
        this.spot = add(this.spot, scale(this.push, elapsed));
        this.turn = turn_by(this.turn, scale(this.spin, elapsed));
        this.yield_to(scenery.cube);
        const floor = this.find_floor(scenery);
        const falling = this.push[1];

        if (floor !== null) this.strike(floor, scenery.top);

        const force = (this.push[1] - falling) / CHIME_KICK;

        if (force > CHIME_MIN) scenery.pond.cues.add('shard', this.spot, force);
        if (this.spot[1] < 0) this.dive(scenery.pond);
    }

    private strike(floor: number, top: number): void {
        assert(Number.isFinite(floor), 'the height of the floor is not finite');
        assert(Number.isFinite(top), 'the top of the plinth is not finite');

        const facing = turn_vector(this.home, this.turn);
        const flat = subtract(VECTOR_UP, scale(facing, facing[1]));
        const steep = length(flat);
        const low = steep * this.radius;
        const [x, y, z] = this.spot;

        if (y - low > floor) return;

        const arm = steep > 0.001 ? scale(flat, -this.radius / steep) : VECTOR_ZERO;
        const falling = this.push[1] + cross(this.spin, arm)[1];
        this.spot = [x, floor + low, z];

        if (falling >= 0) return;

        const lever = cross(arm, VECTOR_UP);
        const inertia_inverse = DISC_INERTIA_INVERSE / this.radius ** 2;
        const resistance = 1 + inertia_inverse * dot(lever, lever);
        const kick = -(1 + REBOUND) * falling / resistance;
        const speed = Math.hypot(this.push[0], this.push[2]);
        const kept = Math.max(0, 1 - GRIP * kick / Math.max(speed, 0.01));
        this.push = [this.push[0] * kept, this.push[1] + kick, this.push[2] * kept];
        this.spin = scale(add(this.spin, scale(lever, inertia_inverse * kick)), SPIN_KEPT);
        this.above = this.spot[1] + 0.01 - top;
        this.lies = length(this.push) < LIE_SPEED ? steep < LIE_STEEP : false;
    }

    private swim(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        const facing = turn_vector(this.home, this.turn);
        const glide = -0.9 * facing[1];
        const [x, y, z] = this.push;

        this.push = [
            ease(x, glide * facing[0], SWIM_RATE, elapsed),
            ease(y, SWIM_FALL, SWIM_RATE, elapsed),
            ease(z, glide * facing[2], SWIM_RATE, elapsed),
        ];

        this.spot = add(this.spot, scale(this.push, elapsed));
        this.turn = turn_by(this.turn, scale(this.spin, elapsed));
    }

    private yield_to(cube: Mover): void {
        assert(cube.size >= 0, 'the size of the cube is negative');

        const [x, y, z] = this.spot;
        const [cube_x, cube_y, cube_z] = cube.spot;
        const bottom = cube_y - cube.size;

        if (Math.max(Math.abs(x - cube_x), Math.abs(z - cube_z)) >= cube.size) return;
        if (y <= bottom) return;
        if (y > cube_y) return;

        this.push = [this.push[0], Math.min(this.push[1], cube.velocity[1]), this.push[2]];
        this.spot = [x, bottom, z];
    }

    public get gone(): boolean {
        return this.spot[1] < DEPTH_GONE;
    }

    public advance(elapsed: number, scenery: Scenery): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(Number.isFinite(scenery.top), 'the top of the plinth is not finite');

        if (this.lies) {
            this.spot = [this.spot[0], scenery.top + this.above, this.spot[2]];
        } else if (this.wet) {
            this.swim(elapsed);
        } else {
            this.fly(elapsed, scenery);
        }
    }

    public start(random: Random): void {
        assert(typeof random === 'function', 'the random source is not a function');

        const { home } = this;
        const force = 2.2 + 4.2 * random();
        const axis = normalize([random() - 0.5, random() - 0.5, random() - 0.5]);

        this.push = [
            home[0] * force + 1.6 * random(),
            2.6 * random() - 0.6 + home[1] * 0.8,
            home[2] * force + 0.8 * (random() - 0.5),
        ];

        this.above = 0;
        this.lies = false;
        this.spin = scale(axis, 4 + 14 * random());
        this.spot = add(MEASURES.glass_center, scale(home, MEASURES.glass_radius));
        this.turn = QUATERNION_STILL;
        this.wet = false;
    }
}

export class Pieces {
    private readonly pieces: readonly Piece[];

    public readonly seeds: Float32Array;

    constructor(random: Random) {
        assert(typeof random === 'function', 'the random source is not a function');

        const { homes, reaches, seeds } = create_shards(random);
        this.pieces = homes.map((home, index) => new Piece(home, at(reaches, index) + 0.03));
        this.seeds = seeds;
    }

    public advance(elapsed: number, scenery: Scenery): void {
        assert(elapsed >= 0, 'the elapsed time is negative');
        assert(Number.isFinite(scenery.top), 'the top of the plinth is not finite');

        const steps = clamp(Math.ceil(elapsed / STEP_SECONDS), 1, STEPS_MAX);

        for (const piece of this.pieces) {
            for (let step = 0; step < steps; step += 1) {
                if (piece.gone) break;

                piece.advance(elapsed / steps, scenery);
            }
        }
    }

    public pack(shining: readonly Lit[]): Float32Array {
        assert(shining.length <= MEASURES.stone_total, 'the number of lit stones is too large');

        const packed = new Float32Array(SHARD_TOTAL * PIECE_FLOATS);

        for (const [index, { gone, home, reach, spot, turn }] of this.pieces.entries()) {
            const warm = shining.reduce((sum, [x, y, z, glow]) => {
                return sum + 0.25 * glow / (0.35 + distance(spot, [x, y, z]) ** 2);
            }, 0);

            packed.set([...home, gone ? 0 : reach, ...spot, warm, ...turn], index * PIECE_FLOATS);
        }

        return packed;
    }

    public scatter(random: Random): void {
        assert(typeof random === 'function', 'the random source is not a function');

        for (const piece of this.pieces) piece.start(random);
    }
}
