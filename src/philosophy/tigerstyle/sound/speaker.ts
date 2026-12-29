import { ref, type Ref } from 'vue';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { Sound, type Touch } from './sound';
import type { Moment } from './cue';

export interface Host {
    readonly create_context: () => AudioContext;
    readonly read_pages: () => readonly string[];
    readonly replay: () => void;
    readonly wanted: Ref<boolean>;
}

const LOST = 'The sound didn’t load.';
const STOPPED = 'The sound stopped.';

export class Speaker {
    public readonly failure = ref('');
    public readonly on = ref(false);
    public readonly wanted: Ref<boolean>;
    private calls = 0;
    private readonly host: Host;
    private opening: Promise<Sound> | null = null;
    private sound: Sound | null = null;

    constructor(host: Host) {
        assert(typeof host.create_context === 'function', 'the sound comes out of something');
        assert(typeof host.read_pages === 'function', 'the sound belongs to some page');
        assert(typeof host.replay === 'function', 'the opening can be played again');
        assert(typeof host.wanted.value === 'boolean', 'the visitor wants sound or not');

        this.host = host;
        this.wanted = host.wanted;
    }

    public close(): void {
        const { opening } = this;
        this.calls += 1;
        this.on.value = false;
        this.opening = null;
        this.sound = null;
        void Promise.allSettled([opening?.then((sound) => sound.close())]);
    }

    public follow(moment: Moment): void {
        assert(moment.since >= 0, 'time ran backwards');

        if (!this.on.value) return;

        try {
            this.sound?.follow(moment);
        } catch (error) {
            this.fail(STOPPED);
            reportError(error);
        }
    }

    public move(touch: Touch): void {
        assert(touch.length > 0, 'a touch has a name');

        if (!this.on.value) return;

        this.sound?.touch(touch);
        void Promise.allSettled([this.prepare()]);
    }

    public rest(): void {
        void this.sound?.rest();
    }

    public async start(asked: boolean): Promise<void> {
        assert(typeof asked === 'boolean', 'the visitor asked for sound, now or before');

        this.calls += 1;
        this.failure.value = '';
        this.on.value = true;
        this.wanted.value = true;

        const { calls } = this;
        const opened = await this.open();

        if (calls !== this.calls) {
            if (!this.on.value) this.rest();

            return;
        }

        if (!opened) {
            this.fail(LOST);

            return;
        }

        if (asked) this.host.replay();

        this.wake();

        if (asked) this.sound?.touch('needle');

        void Promise.allSettled([this.prepare()]);
    }

    public stop(): void {
        this.sound?.touch('lift');
        this.leave();
    }

    public toggle(): void {
        if (this.on.value) {
            this.stop();
        } else {
            void this.start(true);
        }
    }

    public wake(): void {
        void this.sound?.wake();
    }

    private fail(reason: string): void {
        assert(reason.length > 0, 'the visitor is told what went wrong');

        this.failure.value = reason;
        this.leave();
    }

    private leave(): void {
        this.calls += 1;
        this.on.value = false;
        this.wanted.value = false;
        this.rest();
    }

    private async open(): Promise<boolean> {
        this.opening ??= Sound.open(this.host.create_context());

        try {
            this.sound = await this.opening;
            await this.sound.prepare(at(this.host.read_pages(), 0));
        } catch {
            this.opening = this.sound ? this.opening : null;

            return false;
        }

        return true;
    }

    private async prepare(): Promise<void> {
        for (const id of this.host.read_pages()) await this.sound?.prepare(id);
    }
}
