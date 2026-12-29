import { ref, type Ref } from 'vue';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Moment } from '../engine/moment';
import type { Now, Scene } from '../engine/watch';
import type { TouchName } from './score';
import type { Sight, Sound } from './sound';

const LOST = 'The sound didn’t load.';
const STOPPED = 'The sound stopped.';

export interface Host {
    readonly create_context: () => AudioContext;
    readonly read_pages: () => readonly string[];
    readonly wanted: Ref<boolean>;
}

export class Speaker {
    public readonly failure = ref('');
    public readonly on = ref(false);
    public readonly wanted: Ref<boolean>;
    private calls = 0;
    private closes = false;
    private readonly host: Host;
    private opening: Promise<Sound> | null = null;
    private readonly scenes = new WeakMap<Scene, Scene>();
    private sight: Sight | null = null;
    private sound: Sound | null = null;

    constructor(host: Host) {
        assert(typeof host.create_context === 'function', 'the sound comes out of something');
        assert(typeof host.read_pages === 'function', 'the sound belongs to some page');
        assert(typeof host.wanted.value === 'boolean', 'the visitor wants sound or not');

        this.host = host;
        this.wanted = host.wanted;
    }

    public close(): void {
        const { opening } = this;
        this.calls += 1;
        this.on.value = false;
        this.opening = null;
        this.sight = null;
        this.sound = null;
        void Promise.allSettled([opening?.then((sound) => sound.close())]);
    }

    public follow(sight: Sight): void {
        assert(sight.id.length > 0, 'a page has a name');

        const opens = this.closes && this.sight?.id !== sight.id;
        this.sight = sight;

        if (opens) {
            this.closes = false;
            this.touch('part');
        }

        if (!this.on.value) return;

        try {
            this.sound?.follow(sight);
        } catch (error) {
            this.fail(STOPPED);
            reportError(error);
        }
    }

    public move(): void {
        if (!this.on.value) return;

        this.touch('tap');
        void Promise.allSettled([this.prepare()]);
    }

    public overhear(id: string, scene: Scene): Scene {
        assert(id.length > 0, 'a page has a name');
        assert(scene.stills.length > 0, 'the scene has no steps');

        const known = this.scenes.get(scene);

        if (known) return known;

        const follow = this.follow.bind(this);

        function read(now: Now): Moment {
            assert(now.clock >= 0, 'the step has not begun');

            const moment = scene.read(now);
            follow({ id, moment, now });

            return moment;
        }

        const heard = { ...scene, read };
        this.scenes.set(scene, heard);

        return heard;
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

        const woken = this.wake();

        if (asked) this.touch('strike');

        void Promise.allSettled([this.prepare()]);
        await woken;
    }

    public stop(): void {
        this.touch('blow');
        this.leave();
    }

    public toggle(): void {
        if (this.on.value) {
            this.stop();
        } else {
            void this.start(true);
        }
    }

    public turn(id: string): void {
        assert(id.length > 0, 'a page has a name');

        const before = this.closes;
        this.closes = this.sight !== null && this.sight.id !== id;

        if (before) return;
        if (this.closes) this.touch('shut');
    }

    public async wake(): Promise<void> {
        await this.sound?.wake();
        this.look();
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

    private look(): void {
        if (this.sight !== null) this.follow(this.sight);
    }

    private async open(): Promise<boolean> {
        this.opening ??= open_sound(this.host.create_context());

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
        for (const id of this.host.read_pages()) {
            await this.sound?.prepare(id);
            this.look();
        }

        this.sound?.keep(this.host.read_pages());
    }

    private touch(name: TouchName): void {
        assert(name.length > 0, 'a touch has a name');

        if (this.on.value) this.sound?.touch(name);
    }
}

async function open_sound(context: AudioContext): Promise<Sound> {
    assert(context.state !== 'closed', 'the sound is switched off for good');

    void Promise.allSettled([context.resume()]);

    try {
        const [{ LIBRARY }, { Sound }] = await Promise.all([
            import('./library'),
            import('./sound'),
        ]);

        return await Sound.open(context, LIBRARY);
    } catch (error) {
        await context.close();

        throw error;
    }
}
