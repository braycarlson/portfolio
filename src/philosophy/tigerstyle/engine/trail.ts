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
        assert(rows > 0, 'a trail has at least one row');
        assert(life > 0, 'smoke lives for a while');
        assert(wait > 0, 'the rows follow each other');

        this.births = new Float64Array(rows).fill(NEVER);
        this.life = life;
        this.wait = wait;
    }

    public get newest(): number {
        return this.row;
    }

    public advance(step: number, breathes: boolean): boolean {
        assert(step > 0, 'smoke only moves forward');
        assert(typeof breathes === 'boolean', 'somebody breathes or nobody does');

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
        assert(count <= rows, 'the trail is longer than its rows');

        if (first >= 0) return [{ count, first }];

        return [{ count: this.row + 1, first: 0 }, { count: -first, first: first + rows }];
    }

    private is_alive(age: number): boolean {
        assert(age >= 0, 'the rows are counted from the newest');

        const { births, row } = this;
        const born = births[row >= age ? row - age : row - age + births.length] ?? NEVER;

        return this.clock - born < this.life;
    }
}
