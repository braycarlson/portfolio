import { assert } from '@/assert';

const NEVER = -Infinity;

export interface Span {
    readonly count: number;
    readonly first: number;
}

export class Trail {
    private readonly births: Float64Array;
    private readonly life: number;
    private readonly wait: number;
    private clock = 0;
    private row = 0;
    private waited = 0;

    constructor(rows: number, life: number, wait: number) {
        assert(rows > 0, 'the number of rows is not positive');
        assert(life > 0, 'the lifetime of the smoke is not positive');
        assert(wait > 0, 'the interval between the rows is not positive');

        this.births = new Float64Array(rows).fill(NEVER);
        this.life = life;
        this.wait = wait;
    }

    public get newest(): number {
        return this.row;
    }

    public advance(step: number, breathes: boolean): boolean {
        assert(step > 0, 'the time step is not positive');
        assert(typeof breathes === 'boolean', 'the breathes flag is not a boolean');

        this.clock += step;
        this.waited += step;
        const moves = this.waited >= this.wait;

        if (moves) {
            this.row = (this.row + 1) % this.births.length;
            this.waited = 0;
        }

        this.births[this.row] = breathes ? this.clock : NEVER;

        return moves;
    }

    public clear(): void {
        this.births.fill(NEVER);
    }

    public read_ages(): Span | null {
        const rows = this.births.length;
        let first = rows;
        let last = 0;

        for (let age = 0; age < rows; age += 1) {
            if (!this.is_alive(age)) continue;

            first = Math.min(first, age);
            last = age;
        }

        return first < rows ? { count: last - first + 1, first } : null;
    }

    public read_rows(): readonly Span[] {
        const ages = this.read_ages();

        if (!ages) return [];

        const rows = this.births.length;
        const count = ages.first + ages.count;
        const first = this.row - count + 1;
        assert(count <= rows, 'the length of the trail exceeds the number of rows');

        if (first >= 0) return [{ count, first }];

        return [{ count: this.row + 1, first: 0 }, { count: -first, first: first + rows }];
    }

    private is_alive(age: number): boolean {
        assert(age >= 0, 'the age of the row is negative');

        const { births, row } = this;
        const born = births[row >= age ? row - age : row - age + births.length] ?? NEVER;

        return this.clock - born < this.life;
    }
}
