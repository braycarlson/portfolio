import { describe, expect, test } from 'bun:test';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { SOUNDS } from '../catalog';
import { Speaker } from '../speaker';
import { create_fake_buffer, FakeContext, HEARD_NOTHING } from './audio';

const ASLEEP_MS = 420;

class FakeWorker extends EventTarget {
    public ended = false;

    public finish(): void {
        for (const { index, name } of SOUNDS) {
            const data = { index, name, samples: new Float32Array(480) };
            this.dispatchEvent(new MessageEvent('message', { data }));
        }
    }

    public terminate(): void {
        this.ended = true;
    }
}

class LiveContext extends FakeContext {
    public close(): Promise<void> {
        this.state = 'closed';

        return Promise.resolve();
    }

    public resume(): Promise<void> {
        assert(this.state !== 'closed', 'it was closed for good');
        this.state = 'running';

        return Promise.resolve();
    }

    public suspend(): Promise<void> {
        assert(this.state !== 'closed', 'it was closed for good');
        this.state = 'suspended';

        return Promise.resolve();
    }
}

interface Bench {
    readonly contexts: readonly LiveContext[];
    readonly press: () => LiveContext;
    readonly speaker: Speaker;
    readonly workers: readonly FakeWorker[];
}

function create_bench(wanted = true): Bench {
    assert(typeof wanted === 'boolean', 'sound is wanted or it is not');

    const contexts: LiveContext[] = [];
    const workers: FakeWorker[] = [];

    function create_context(): AudioContext {
        const context = new LiveContext();
        contexts.push(context);
        assert(contexts.includes(context), 'the context is lost');

        return context as unknown as AudioContext;
    }

    function create_worker(): Worker {
        const worker = new FakeWorker();
        workers.push(worker);
        assert(workers.includes(worker), 'the worker is lost');

        return worker as unknown as Worker;
    }

    const devices = { create_buffer: create_fake_buffer, create_context, create_worker };
    const speaker = new Speaker(wanted, devices);

    function press(): LiveContext {
        speaker.start();
        at(workers, 0).finish();

        return at(contexts, 0);
    }

    return { contexts, press, speaker, workers };
}

describe('the speaker', () => {
    test('makes its sounds with the first moving picture and waits for a press', () => {
        const bench = create_bench();
        bench.speaker.hear({ ...HEARD_NOTHING, cuts: true });

        expect(bench.workers.length).toBe(0);

        bench.speaker.hear(HEARD_NOTHING);
        bench.speaker.hear(HEARD_NOTHING);

        expect(bench.workers.length).toBe(1);
        expect(bench.contexts.length).toBe(0);
    });

    test('starts with a press and starts only once', () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.start();

        expect(bench.contexts.length).toBe(1);
        expect(bench.workers.length).toBe(1);
        expect(context.state).toBe('running');
        expect(context.find('source').length).toBeGreaterThan(0);
    });

    test('loads nothing and starts nothing when no sound is wanted', () => {
        const bench = create_bench(false);
        bench.speaker.hear(HEARD_NOTHING);
        bench.speaker.start();
        bench.speaker.tap();

        expect(bench.workers.length).toBe(0);
        expect(bench.contexts.length).toBe(0);

        bench.speaker.want(true);

        expect(bench.contexts.length).toBe(0);

        bench.speaker.start();

        expect(bench.workers.length).toBe(1);
        expect(bench.contexts.length).toBe(1);
    });

    test('turns off at once and is not heard again by a tap', async () => {
        const bench = create_bench();
        const context = bench.press();
        const before = context.find('source').length;
        bench.speaker.want(false);
        bench.speaker.tap();
        await Bun.sleep(ASLEEP_MS);

        expect(context.state).toBe('suspended');
        expect(context.find('source').length).toBe(before);

        bench.speaker.want(true);

        expect(context.state).toBe('running');
    });

    test('sleeps soon after the picture stands still and wakes with it', async () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.freeze(true);

        expect(context.state).toBe('running');

        await Bun.sleep(ASLEEP_MS);

        expect(context.state).toBe('suspended');

        bench.speaker.freeze(false);

        expect(context.state).toBe('running');

        await Bun.sleep(ASLEEP_MS);

        expect(context.state).toBe('running');
    });

    test('stays awake when the picture stands still for only a moment', async () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.freeze(true);
        bench.speaker.freeze(false);
        await Bun.sleep(ASLEEP_MS);

        expect(context.state).toBe('running');
    });

    test('stays asleep behind another window, even when it is played again', async () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.hide(true);
        bench.speaker.freeze(true);
        bench.speaker.freeze(false);
        await Bun.sleep(ASLEEP_MS);

        expect(context.state).toBe('suspended');

        bench.speaker.hide(false);

        expect(context.state).toBe('running');
    });

    test('is awake for a tap while the picture stands still, and only for that', async () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.freeze(true);
        await Bun.sleep(ASLEEP_MS);
        const before = context.find('source').length;
        bench.speaker.tap();

        expect(context.state).toBe('running');
        expect(context.find('source').length).toBe(before + 1);

        await Bun.sleep(ASLEEP_MS);

        expect(context.state).toBe('suspended');
    });

    test('ends with the page', () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.dispose();

        expect(context.state).toBe('closed');
        expect(at(bench.workers, 0).ended).toBe(true);
    });
});
