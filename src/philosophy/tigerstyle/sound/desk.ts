import { assert } from '@/assert';
import type { Clip } from './clips';

const ROOM = 0.16;

export class Desk {
    public readonly context: BaseAudioContext;
    public readonly floor: GainNode;
    public readonly room: GainNode;
    private readonly master: GainNode;

    constructor(context: BaseAudioContext, room: Clip) {
        assert(context.sampleRate > 0, 'the sound has no speed');
        assert(room.long > 0, 'the club has a room');

        const guard = context.createDynamicsCompressor();
        guard.attack.value = 0.003;
        guard.knee.value = 4;
        guard.ratio.value = 20;
        guard.release.value = 0.18;
        guard.threshold.value = -3;

        const walls = context.createConvolver();
        walls.buffer = cut_room(context, room);

        this.context = context;
        this.floor = context.createGain();
        this.master = context.createGain();
        this.master.gain.value = 0;
        this.room = context.createGain();
        this.room.gain.value = ROOM;
        this.floor.connect(this.master);
        this.room.connect(walls).connect(this.master);
        this.master.connect(guard).connect(context.destination);
    }

    public fade(level: number, seconds: number): void {
        assert(level >= 0, 'the club is loud or silent');
        assert(seconds > 0, 'the club is not switched, it is faded');

        this.master.gain.setTargetAtTime(level, this.context.currentTime, seconds / 4);
    }
}

function cut_room(context: BaseAudioContext, { buffer, from, long }: Clip): AudioBuffer {
    assert(context.sampleRate > 0, 'the sound has no speed');
    assert(buffer.duration >= from + long, 'a clip ends inside its recording');
    assert(from >= 0, 'a clip begins inside its recording');
    assert(long > 0, 'the club has a room');

    const { numberOfChannels: sides, sampleRate: rate } = buffer;
    const count = Math.floor(long * rate);
    const first = Math.floor(from * rate);
    const room = context.createBuffer(sides, count, rate);

    for (let side = 0; side < sides; side += 1) {
        room.copyToChannel(buffer.getChannelData(side).slice(first, first + count), side);
    }

    return room;
}
