import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Queue, type Rhythm } from '../engine/queue';

const FRAME_ROOM = 8;
const JOBS = 24;
const TURNS_MOST = 1000;

interface Turn {
    readonly kind: 'frame' | 'turn';
    readonly spent: number;
}

class Desk implements Rhythm {
    public readonly order: number[] = [];
    public readonly queue: Queue;
    public readonly turns: Turn[] = [];
    private clock = 0;
    private since = 0;

    constructor(rushes: boolean) {
        assert(typeof rushes === 'boolean', 'the work is urgent or it is not');

        this.queue = new Queue(this);
        this.queue.rushes = rushes;
    }

    public read_clock(): number {
        assert(this.clock >= 0, 'the clock ran backwards');

        return this.clock;
    }

    public async wait_for_frame(): Promise<void> {
        await this.wait('frame');
    }

    public async wait_for_turn(): Promise<void> {
        await this.wait('turn');
    }

    public async work(costs: readonly number[]): Promise<void> {
        assert(costs.length > 0, 'there is nothing to do');
        assert(costs.every((cost) => cost >= 0), 'work takes time');

        await Promise.all(costs.map((cost, index) => this.queue.add(() => {
            this.clock += cost;
            this.order.push(index);
        })));

        this.turns.push({ kind: 'turn', spent: this.clock - this.since });
    }

    private async wait(kind: Turn['kind']): Promise<void> {
        assert(kind.length > 0, 'nobody knows what to wait for');
        assert(this.turns.length < TURNS_MOST, 'the work is never done');

        this.turns.push({ kind, spent: this.clock - this.since });
        this.since = this.clock;
    }
}

describe('the work between the pictures', () => {
    test.each([true, false])('is all done, in its order (rushes: %p)', async (rushes) => {
        const desk = new Desk(rushes);
        await desk.work(Array.from({ length: JOBS }, (_, index) => index % 5));
        expect(desk.order).toEqual(Array.from({ length: JOBS }, (_, index) => index));
    });

    test('never takes more than its share of a picture', async () => {
        const desk = new Desk(false);
        await desk.work(Array.from({ length: JOBS }, (_, index) => 1 + index % 4));
        expect(Math.max(...desk.turns.map(({ spent }) => spent))).toBeLessThan(FRAME_ROOM);
        expect(desk.turns.slice(0, -1).every(({ kind }) => kind === 'frame')).toBeTrue();
    });

    test('is done one by one when each piece takes long', async () => {
        const desk = new Desk(false);
        await desk.work([9, 9, 9]);
        expect(desk.turns.map(({ spent }) => spent)).toEqual([0, 9, 9, 9]);
    });

    test('does not wait for a picture while nothing is shown', async () => {
        const desk = new Desk(true);
        await desk.work([3, 3, 3]);
        expect(desk.turns.every(({ kind }) => kind === 'turn')).toBeTrue();
    });

    test('goes on after a piece that failed', async () => {
        const { queue } = new Desk(false);

        const outcomes = await Promise.allSettled([
            queue.add(() => 1),
            queue.add(() => { throw new Error('broken'); }),
            queue.add(() => 3),
        ]);

        const done = outcomes.map(({ status }) => status === 'fulfilled');
        const later = await queue.add(() => 4);
        expect(done).toEqual([true, false, true]);
        expect(later).toBe(4);
    });

    test.each([true, false])('is reported once, after it began (rushes: %p)', async (rushes) => {
        const { queue } = new Desk(rushes);
        const idle = queue.take_work();
        const made = queue.add(() => 1);
        const asked = queue.take_work();
        await made;

        expect([idle, asked]).toEqual([false, false]);
        expect(queue.take_work()).toBeTrue();
        expect(queue.take_work()).toBeFalse();
    });
});
