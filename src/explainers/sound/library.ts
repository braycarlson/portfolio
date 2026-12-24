import { assert } from '@/utils/assert';
import { describe_sound, SOUND_NAMES, SOUNDS, type SoundId, type SoundName } from './catalog';
import { SAMPLE_RATE } from './samples';
import type { Devices } from './devices';

export interface Recording extends SoundId {
    readonly samples: Float32Array<ArrayBuffer>;
}

export class Library {
    private readonly buffers = new Map<SoundName, AudioBuffer[]>();
    private readonly create_buffer: Devices['create_buffer'];
    private left = SOUNDS.length;
    private readonly room: Float32Array<ArrayBuffer>[] = [];

    constructor({ create_buffer }: Pick<Devices, 'create_buffer'>) {
        assert(typeof create_buffer === 'function', 'the sounds have to be kept somewhere');

        this.create_buffer = create_buffer;
    }

    private keep(
        name: SoundName,
        index: number,
        sides: readonly Float32Array<ArrayBuffer>[],
    ): void {
        assert(SOUND_NAMES.includes(name), 'there is no such sound');
        assert(index >= 0, 'the sounds are counted from zero');
        assert(sides.length > 0, 'a sound has at least one side');

        const [first] = sides;
        assert(first !== undefined, 'a sound has at least one side');

        const buffer = this.create_buffer({
            length: first.length,
            'numberOfChannels': sides.length,
            'sampleRate': SAMPLE_RATE,
        });

        for (const [side, samples] of sides.entries()) buffer.copyToChannel(samples, side);

        const kept = this.buffers.get(name) ?? [];
        kept[index] = buffer;
        this.buffers.set(name, kept);
    }

    public get complete(): boolean {
        return this.left === 0;
    }

    public add({ index, name, samples }: Recording): void {
        assert(SOUND_NAMES.includes(name), 'there is no such sound');
        assert(index < describe_sound(name).total, 'there are fewer of these');
        assert(samples.length > 0, 'the sound is empty');
        assert(this.left > 0, 'every sound is already here');

        this.left -= 1;

        if (name === 'room') {
            this.room[index] = samples;

            if (this.room.length === describe_sound(name).total) this.keep(name, 0, this.room);
        } else {
            this.keep(name, index, [samples]);
        }
    }

    public find({ index, name }: SoundId): AudioBuffer {
        assert(index >= 0, 'the sounds are counted from zero');
        assert(name.length > 0, 'a sound has a name');

        const buffer = this.buffers.get(name)?.[index];
        assert(buffer !== undefined, 'the sound is not here yet');

        return buffer;
    }
}
