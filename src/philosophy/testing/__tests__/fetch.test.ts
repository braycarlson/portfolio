import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { fetch_answer } from '../engine/fetch';

const ADDRESS = '/assets/strip.webp';

type Reply = Response | 'lost';

class Line {
    public readonly asked: string[] = [];
    public readonly waits: number[] = [];
    private readonly replies: readonly Reply[];

    constructor(replies: readonly Reply[]) {
        assert(replies.length > 0, 'nobody answers');

        this.replies = replies;
    }

    public async ask(address: string): Promise<Response> {
        assert(address === ADDRESS, 'this is another picture');

        const reply = this.replies[this.asked.length];
        this.asked.push(address);
        assert(reply !== undefined, 'nobody expected another question');

        if (reply === 'lost') throw new TypeError('the line is dead');

        return reply;
    }

    public async fetch(): Promise<Response> {
        assert(this.asked.length === 0, 'a line is used once');

        return fetch_answer(ADDRESS, this.ask.bind(this), this.wait.bind(this));
    }

    private async wait(milliseconds: number): Promise<void> {
        assert(milliseconds > 0, 'there is nothing to wait for');

        this.waits.push(milliseconds);
    }
}

async function find_failure(line: Line): Promise<string> {
    assert(line.asked.length === 0, 'a line is used once');

    const [asked] = await Promise.allSettled([line.fetch()]);
    assert(asked.status === 'rejected', 'the picture did load');

    return String(asked.reason);
}

describe('a picture', () => {
    test('is asked for once when all is well', async () => {
        const good = new Response('art');
        const line = new Line([good]);
        const answer = await line.fetch();
        expect(answer).toBe(good);
        expect(line.asked).toHaveLength(1);
        expect(line.waits).toEqual([]);
    });

    test('is asked for again when the line is dead or the server is ill', async () => {
        const good = new Response('art');
        const line = new Line(['lost', new Response('', { status: 503 }), good]);
        const answer = await line.fetch();
        expect(answer).toBe(good);
        expect(line.asked).toHaveLength(3);
        expect(line.waits).toHaveLength(2);
        expect(line.waits[1]).toBeGreaterThan(Number(line.waits[0]));
    });

    test('is given up after three tries, with the reason', async () => {
        const line = new Line(['lost', 'lost', 'lost']);
        const failure = await find_failure(line);
        expect(failure).toContain(ADDRESS);
        expect(failure).toContain('the line is dead');
        expect(line.asked).toHaveLength(3);
    });

    test('that does not exist is not asked for twice', async () => {
        const line = new Line([new Response('', { status: 404 })]);
        const failure = await find_failure(line);
        expect(failure).toContain('404');
        expect(line.asked).toHaveLength(1);
    });
});
