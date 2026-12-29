import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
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
        assert(this.state !== 'closed', 'the audio context is closed');
        this.state = 'running';

        return Promise.resolve();
    }

    public suspend(): Promise<void> {
        assert(this.state !== 'closed', 'the audio context is closed');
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
    assert(typeof wanted === 'boolean', 'the wanted flag is not a boolean');

    const contexts: LiveContext[] = [];
    const workers: FakeWorker[] = [];

    function create_context(): AudioContext {
        const context = new LiveContext();
        contexts.push(context);
        assert(contexts.includes(context), 'the context is not in the list');

        return context as unknown as AudioContext;
    }

    function create_worker(): Worker {
        const worker = new FakeWorker();
        workers.push(worker);
        assert(workers.includes(worker), 'the worker is not in the list');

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

describe('Speaker', () => {
    test('loads the sounds at the first moving frame but does not create a context', () => {
        const bench = create_bench();
        bench.speaker.hear({ ...HEARD_NOTHING, cuts: true });

        expect(bench.workers.length).toBe(0);

        bench.speaker.hear(HEARD_NOTHING);
        bench.speaker.hear(HEARD_NOTHING);

        expect(bench.workers.length).toBe(1);
        expect(bench.contexts.length).toBe(0);
    });

    test('start creates 1 context and 1 worker even if it is called twice', () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.start();

        expect(bench.contexts.length).toBe(1);
        expect(bench.workers.length).toBe(1);
        expect(context.state).toBe('running');
        expect(context.find('source').length).toBeGreaterThan(0);
    });

    test('does not create a worker or a context while the sound is off', () => {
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

    test('suspends the context and ignores taps when the sound is turned off', async () => {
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

    test('freeze(true) suspends the context and freeze(false) resumes it', async () => {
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

    test('does not suspend the context for a short freeze', async () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.freeze(true);
        bench.speaker.freeze(false);
        await Bun.sleep(ASLEEP_MS);

        expect(context.state).toBe('running');
    });

    test('freeze(false) does not resume the context while the page is hidden', async () => {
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

    test('resumes the context for a tap in a still picture and suspends it again', async () => {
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

    test('dispose closes the context and terminates the worker', () => {
        const bench = create_bench();
        const context = bench.press();
        bench.speaker.dispose();

        expect(context.state).toBe('closed');
        expect(at(bench.workers, 0).ended).toBe(true);
    });
});
