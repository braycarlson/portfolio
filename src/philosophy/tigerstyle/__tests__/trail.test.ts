import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { Trail, type Span } from '../engine/trail';

const NEVER = -Infinity;
const STEP_LEAST = 1 / 240;
const STEP_MOST = 1 / 20;
const TURNS = 4000;
const WAIT = 1 / 36;

class Diary {
    private readonly births = [NEVER];
    private readonly wait: number;
    private clock = 0;
    private waited = 0;

    constructor(wait: number) {
        assert(wait > 0, 'the rows follow each other');

        this.wait = wait;
    }

    public advance(step: number, breathes: boolean): boolean {
        assert(step > 0, 'smoke only moves forward');
        assert(typeof breathes === 'boolean', 'somebody breathes or nobody does');

        this.clock += step;
        this.waited += step;
        const starts = this.waited >= this.wait;

        if (starts) {
            this.births.push(NEVER);
            this.waited = 0;
        }

        this.births[this.births.length - 1] = breathes ? this.clock : NEVER;

        return starts;
    }

    public list_ages(rows: number, life: number): readonly number[] {
        assert(rows > 0, 'the trail has at least one row');
        assert(life > 0, 'smoke lives for a while');

        const recent = this.births.toReversed().slice(0, rows);

        return recent.flatMap((born, age) => (this.clock - born < life ? [age] : []));
    }
}

function create_span(ages: readonly number[]): Span | null {
    assert(ages.every((age) => age >= 0), 'the rows are counted from the newest');

    if (ages.length === 0) return null;

    const [first, last] = [Math.min(...ages), Math.max(...ages)];

    return { count: last - first + 1, first };
}

function list_rows(trail: Trail): readonly number[] {
    assert(trail.newest >= 0, 'the rows are counted from zero');

    return trail.read_rows().flatMap(({ count, first }) => (
        Array.from({ length: count }, (_, index) => first + index)
    )).sort((left, right) => left - right);
}

describe.each([
    ['short', 9, 4, WAIT],
    ['long', 90, 0.8, WAIT],
    ['even', 72, 2, WAIT],
    ['sparse', 36, 2, 2 * WAIT],
] as const)('a %s trail', (_, rows, life, wait) => {
    test('knows which of its rows still show smoke', () => {
        const random = create_random(rows);
        const [diary, trail] = [new Diary(wait), new Trail(rows, life, wait)];
        let breathes = false;
        let shown = 0;

        for (let turn = 0; turn < TURNS; turn += 1) {
            const step = mix(STEP_LEAST, STEP_MOST, random());

            if (random() < 0.03) breathes = !breathes;

            const [starts, started] = [
                diary.advance(step, breathes),
                trail.advance(step, breathes),
            ];

            const alive = diary.list_ages(rows, life);

            const needed = Array.from({ length: Math.max(-1, ...alive) + 1 }, (_row, age) => (
                (trail.newest - age + rows) % rows
            )).sort((left, right) => left - right);

            shown += Math.min(1, alive.length);

            expect(started).toBe(starts);
            expect(trail.read_ages()).toEqual(create_span(alive));
            expect(list_rows(trail)).toEqual(needed);
        }

        expect(shown).toBeGreaterThan(TURNS / 4);
        expect(shown).toBeLessThan(TURNS);
    });

    test('is empty once it is cleared', () => {
        const trail = new Trail(rows, life, wait);
        trail.advance(1, true);

        expect(trail.read_ages()).not.toBeNull();

        trail.clear();

        expect(trail.read_ages()).toBeNull();
        expect(trail.read_rows()).toEqual([]);
    });
});
