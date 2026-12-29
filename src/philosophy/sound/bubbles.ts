import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { count_samples, SAMPLE_RATE } from './samples';
import type { Random } from '@/philosophy/engine/random';
import type { Pair } from '@/philosophy/engine/vector';

const ATTACK_SECONDS = 0.0012;
const DRAG_HEAT = 0.0072;
const DRAG_WAVES = 0.13;
const FAINT = 1e-4;
const HERTZ_METRES = 3;
const LOUDER_LARGE = 1.5;
const RADIUS_LOUD = 0.01;
const RISE_MOST = 1;

export interface Bubble {
    readonly gain: number;
    readonly radius: number;
    readonly rise: number;
    readonly start: number;
}

export interface Bubbling {
    readonly fade?: number;
    readonly gain: number;
    readonly per_second: number;
    readonly radii: Pair;
    readonly rises: Pair;
    readonly seconds: number;
    readonly start?: number;
    readonly wraps?: boolean;
}

export function add_bubble(
    target: Float32Array,
    { gain, radius, rise, start }: Bubble,
    wraps = false,
): void {
    assert(target.length > 0, 'the target buffer is empty');
    assert(gain > 0, 'the gain is not positive');
    assert(radius > 0, 'the radius is not positive');
    assert(rise >= 0, 'the rise is negative');
    assert(start >= 0, 'the start time is negative');
    assert(typeof wraps === 'boolean', 'the wraps flag is not a boolean');

    const drag = DRAG_WAVES / radius + DRAG_HEAT * radius ** -1.5;
    const hertz = HERTZ_METRES / radius;
    const first = count_samples(start);
    const rising = count_samples(ATTACK_SECONDS);
    const total = Math.ceil(-Math.log(FAINT) / drag * SAMPLE_RATE);
    const { length } = target;
    let turn = 0;

    for (let late = 0; late < total; late += 1) {
        const place = wraps ? (first + late) % length : first + late;

        if (place >= length) return;

        const seconds = late / SAMPLE_RATE;
        const swell = Math.min(1, late / rising);
        const higher = 1 + Math.min(RISE_MOST, rise * drag * seconds);
        turn += 2 * Math.PI * hertz * higher / SAMPLE_RATE;
        const height = swell * Math.exp(-drag * seconds) * Math.sin(turn);
        target[place] = (target[place] ?? 0) + gain * height;
    }
}

export function add_bubbles(target: Float32Array, random: Random, bubbling: Bubbling): void {
    assert(target.length > 0, 'the target buffer is empty');
    assert(typeof random === 'function', 'the random source is not a function');
    assert(bubbling.per_second * bubbling.seconds >= 1, 'the number of bubbles is less than 1');

    const { fade, gain, per_second, radii, rises, seconds, start = 0, wraps } = bubbling;
    assert(Math.min(...radii, ...rises) > 0, 'a radius or a rise is not positive');

    const [small, large] = radii.map(Math.log) as [number, number];

    for (let count = 0; count < per_second * seconds; count += 1) {
        const late = seconds * random();
        const kept = fade ? Math.exp(-late / fade) : 1;
        const radius = Math.exp(mix(small, large, random()));
        const louder = (radius / RADIUS_LOUD) ** LOUDER_LARGE;
        const level = gain * kept * louder * (0.25 + 0.75 * random());
        const rise = mix(...rises, random());
        add_bubble(target, { gain: level, radius, rise, start: start + late }, wraps);
    }
}
