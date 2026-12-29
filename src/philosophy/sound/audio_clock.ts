import { assert } from '@/assert';

const MEMORY_SECONDS = 0.25;

interface Reading {
    readonly lead: number;
    readonly wall: number;
}

export class AudioClock {
    private readings: readonly Reading[] = [];

    public read(audio: number, wall: number): number {
        assert(audio >= 0, 'the audio time is negative');
        assert(wall >= 0, 'the wall clock time is negative');

        const kept = this.readings.filter((reading) => wall - reading.wall < MEMORY_SECONDS);
        this.readings = [...kept, { lead: audio - wall, wall }];

        const time = wall + Math.max(...this.readings.map(({ lead }) => lead));
        assert(time > audio - 1e-6, 'the calculated time is less than the audio time');

        return Math.max(audio, time);
    }
}
