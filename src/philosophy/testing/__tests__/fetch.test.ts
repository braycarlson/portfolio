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
        assert(replies.length > 0, 'the list of replies is empty');

        this.replies = replies;
    }

    public async ask(address: string): Promise<Response> {
        assert(address === ADDRESS, 'the address is not the expected address');

        const reply = this.replies[this.asked.length];
        this.asked.push(address);
        assert(reply !== undefined, 'there is no reply for this request');

        if (reply === 'lost') throw new TypeError('the connection failed');

        return reply;
    }

    public async fetch(): Promise<Response> {
        assert(this.asked.length === 0, 'the line already received a request');

        return fetch_answer(ADDRESS, this.ask.bind(this), this.wait.bind(this));
    }

    private async wait(milliseconds: number): Promise<void> {
        assert(milliseconds > 0, 'the wait time is not positive');

        this.waits.push(milliseconds);
    }
}

async function find_failure(line: Line): Promise<string> {
    assert(line.asked.length === 0, 'the line already received a request');

    const [asked] = await Promise.allSettled([line.fetch()]);
    assert(asked.status === 'rejected', 'the request did not fail');

    return String(asked.reason);
}

describe('fetch_answer', () => {
    test('sends one request when the first response is successful', async () => {
        const good = new Response('art');
        const line = new Line([good]);
        const answer = await line.fetch();
        expect(answer).toBe(good);
        expect(line.asked).toHaveLength(1);
        expect(line.waits).toEqual([]);
    });

    test('repeats the request after a network error or a server error', async () => {
        const good = new Response('art');
        const line = new Line(['lost', new Response('', { status: 503 }), good]);
        const answer = await line.fetch();
        expect(answer).toBe(good);
        expect(line.asked).toHaveLength(3);
        expect(line.waits).toHaveLength(2);
        expect(line.waits[1]).toBeGreaterThan(Number(line.waits[0]));
    });

    test('throws an error with the address and the reason after 3 failed requests', async () => {
        const line = new Line(['lost', 'lost', 'lost']);
        const failure = await find_failure(line);
        expect(failure).toContain(ADDRESS);
        expect(failure).toContain('the connection failed');
        expect(line.asked).toHaveLength(3);
    });

    test('does not repeat the request after the status 404', async () => {
        const line = new Line([new Response('', { status: 404 })]);
        const failure = await find_failure(line);
        expect(failure).toContain('404');
        expect(line.asked).toHaveLength(1);
    });
});
