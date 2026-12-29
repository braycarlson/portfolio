import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { create_highpass, create_lowpass, filter_samples } from './filters';
import { create_noise } from './noise';
import { count_samples, create_samples, fade_edges, mix_into, SAMPLE_RATE } from './samples';
import type { Random } from '@/philosophy/engine/random';

const ECHO_SECONDS = Object.freeze([0.019, 0.031, 0.043, 0.059, 0.077]);
const FALL = -Math.log(1e-3);
const ROOM_SECONDS = 3.4;
const SWELL_SECONDS = 0.09;
const WAIT_SECONDS = 0.02;

const BANDS = Object.freeze([
    Object.freeze({ gain: 0.7, high: 260, low: 70, seconds: 3 }),
    Object.freeze({ gain: 1, high: 900, low: 260, seconds: 2.7 }),
    Object.freeze({ gain: 0.62, high: 2600, low: 900, seconds: 1.9 }),
    Object.freeze({ gain: 0.2, high: 6500, low: 2600, seconds: 1 }),
]);

function add_echoes(target: Float32Array, random: Random): void {
    assert(target.length > 0, 'the target buffer is empty');
    assert(typeof random === 'function', 'the random source is not a function');

    const wait = count_samples(0.006);
    const echo = filter_samples(create_noise(random, wait), create_lowpass(1800));

    for (const [index, seconds] of ECHO_SECONDS.entries()) {
        const late = seconds * (0.92 + 0.16 * random());
        mix_into(target, echo, 0.9 * 0.72 ** index, late);
    }
}

export function render_room(random: Random): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');

    const room = create_samples(ROOM_SECONDS);
    const total = room.length - count_samples(WAIT_SECONDS);

    for (const { gain, high, low, seconds } of BANDS) {
        const noise = create_noise(random, total);
        const band = filter_samples(noise, create_highpass(low), create_lowpass(high));

        for (let index = 0; index < total; index += 1) {
            const clock = index / SAMPLE_RATE;
            const left = Math.exp(-FALL * clock / seconds) * smooth(0, SWELL_SECONDS, clock);
            band[index] = (band[index] ?? 0) * left;
        }

        mix_into(room, band, gain, WAIT_SECONDS);
    }

    add_echoes(room, random);
    fade_edges(room, 0, 0.4);
    let energy = 0;

    for (const sample of room) energy += sample ** 2;

    assert(energy > 0, 'the energy of the room is not positive');

    return room.map((sample) => sample / Math.sqrt(energy));
}
