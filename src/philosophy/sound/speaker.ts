import { assert } from '@/assert';
import { AudioClock } from './audio_clock';
import { DEVICES, type Devices } from './devices';
import { Library, type Recording } from './library';
import { Soundtrack, type Music } from './soundtrack';
import type { Heard } from '@/philosophy/engine/stage';

const FALL_SECONDS = 0.16;
const HUSH_SECONDS = 0.5;
const RISE_SECONDS = 0.3;
const SLEEP_MILLISECONDS = 320;
const START_SECONDS = 2.4;

export class Speaker {
    private asleep: ReturnType<typeof setTimeout> | undefined;
    private readonly clock = new AudioClock();
    private context: AudioContext | null = null;
    private readonly devices: Devices;
    private frozen = false;
    private hidden = false;
    private readonly library: Library;
    private music: Music = { chord: 'home', tune: 0 };
    private quiet = false;
    private soundtrack: Soundtrack | null = null;
    private wanted: boolean;
    private worker: Worker | null = null;

    constructor(wanted: boolean, devices = DEVICES) {
        assert(typeof wanted === 'boolean', 'the wanted flag is not a boolean');
        assert(typeof devices.create_context === 'function', 'create_context is not a function');

        this.devices = devices;
        this.library = new Library(devices);
        this.wanted = wanted;
    }

    private get awake(): boolean {
        return this.wanted && ![this.frozen, this.hidden].includes(true);
    }

    private get time(): number {
        return this.clock.read(this.context?.currentTime ?? 0, performance.now() / 1000);
    }

    private load(): void {
        if (this.worker) return;

        this.worker = this.devices.create_worker();

        this.worker.addEventListener('message', ({ data }: MessageEvent<Recording>) => {
            this.library.add(data);

            if (this.library.complete) this.settle();
        });
    }

    private settle(): void {
        const { context } = this;

        if (!context) return;

        const fresh = this.soundtrack ? false : this.library.complete;

        if (fresh) {
            this.soundtrack = new Soundtrack(context, this.library, this.time);
            this.soundtrack.turn(this.music, this.time);
            this.soundtrack.hush(this.quiet, this.time, HUSH_SECONDS);
        }

        if (this.awake) {
            this.wake(context);
            this.soundtrack?.mixer.fade(1, this.time, fresh ? START_SECONDS : RISE_SECONDS);
        } else {
            this.soundtrack?.mixer.fade(0, this.time, FALL_SECONDS);
            this.sleep(context);
        }
    }

    private sleep(context: AudioContext): void {
        assert(context.state !== 'closed', 'the audio context is closed');

        clearTimeout(this.asleep);
        this.asleep = setTimeout(() => void context.suspend(), SLEEP_MILLISECONDS);
    }

    private wake(context: AudioContext): void {
        assert(context.state !== 'closed', 'the audio context is closed');

        clearTimeout(this.asleep);

        if (context.state !== 'running') void context.resume();
    }

    public dispose(): void {
        clearTimeout(this.asleep);
        this.worker?.terminate();
        void this.context?.close();
        this.context = null;
        this.soundtrack = null;
    }

    public freeze(frozen: boolean): void {
        assert(typeof frozen === 'boolean', 'the frozen flag is not a boolean');

        if (frozen === this.frozen) return;

        this.frozen = frozen;
        this.settle();
    }

    public hear(heard: Heard): void {
        assert(heard.pace > 0, 'the pace is not positive');

        if (!this.wanted) return;
        if (!heard.cuts) this.load();
        if (this.context?.state !== 'running') return;

        this.soundtrack?.hear(heard, this.time);
    }

    public hide(hidden: boolean): void {
        assert(typeof hidden === 'boolean', 'the hidden flag is not a boolean');

        if (hidden === this.hidden) return;

        this.hidden = hidden;
        this.settle();
    }

    public hush(quiet: boolean): void {
        assert(typeof quiet === 'boolean', 'the quiet flag is not a boolean');

        this.quiet = quiet;
        this.soundtrack?.hush(quiet, this.time, HUSH_SECONDS);
    }

    public start(): void {
        if (!this.wanted) return;

        this.load();

        if (this.context) {
            if (this.awake) this.wake(this.context);
        } else {
            this.context = this.devices.create_context();
            this.settle();
        }
    }

    public tap(): void {
        if (!this.context) return;
        if (!this.wanted) return;

        this.wake(this.context);
        this.soundtrack?.tap(this.time);

        if (!this.awake) this.sleep(this.context);
    }

    public turn(music: Music): void {
        assert(music.tune >= 0, 'the tune index is negative');

        this.music = music;
        this.soundtrack?.turn(music, this.time);
    }

    public want(wanted: boolean): void {
        assert(typeof wanted === 'boolean', 'the wanted flag is not a boolean');

        if (wanted === this.wanted) return;

        this.wanted = wanted;
        this.settle();
    }
}
