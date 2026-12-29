import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { filter_samples, type Filter } from './filters';
import { count_samples, SAMPLE_RATE } from './samples';
import type { Random } from '@/philosophy/engine/random';

const FAINT = 1e-4;
const FLUTTER_HERTZ = 55;

export interface Burst {
    readonly attack: number;
    readonly fade: number;
    readonly filters: readonly Filter[];
    readonly flutter?: number;
    readonly gain: number;
    readonly start?: number;
}

function create_waver(random: Random, seconds: number): (clock: number) => number {
    assert(typeof random === 'function', 'the random source is not a function');
    assert(seconds > 0, 'the duration is not positive');

    const total = Math.ceil(seconds * FLUTTER_HERTZ) + 2;
    const heights = create_noise(random, total);

    function waver_at(clock: number): number {
        assert(clock >= 0, 'the clock is negative');

        const place = clock * FLUTTER_HERTZ;
        const index = Math.min(Math.floor(place), total - 2);
        const [from, to] = [heights[index] ?? 0, heights[index + 1] ?? 0];
        const height = from + (to - from) * smooth(0, 1, place - index);
        assert(Math.abs(height) <= 1, 'the height is not between -1 and 1');

        return height;
    }

    return waver_at;
}

function measure_level(samples: Float32Array): number {
    assert(samples.length > 0, 'the list of samples is empty');

    let sum = 0;

    for (const sample of samples) sum += sample ** 2;

    const level = Math.sqrt(sum / samples.length);
    assert(level > 0, 'the level is not positive');

    return level;
}

export function add_burst(target: Float32Array, random: Random, burst: Burst): void {
    assert(target.length > 0, 'the target buffer is empty');
    assert(typeof random === 'function', 'the random source is not a function');
    assert(Math.min(burst.attack, burst.fade) > 0, 'the attack or the fade is not positive');

    const { attack, fade, filters, flutter = 0, gain, start = 0 } = burst;
    assert(Math.abs(flutter - 0.5) <= 0.5, 'the flutter is not between 0 and 1');

    const seconds = attack - fade * Math.log(FAINT);
    const total = count_samples(seconds);
    const shaped = filter_samples(create_noise(random, total), ...filters);
    const first = count_samples(start);
    const level = gain / measure_level(shaped);
    const waver = create_waver(random, seconds);

    for (let late = 0; late < Math.min(total, target.length - first); late += 1) {
        const clock = late / SAMPLE_RATE;
        const swell = smooth(0, attack, clock);
        const left = Math.exp(-Math.max(0, clock - attack) / fade);
        const height = (shaped[late] ?? 0) * swell * left * (1 + flutter * waver(clock));
        target[first + late] = (target[first + late] ?? 0) + level * height;
    }
}

export function create_noise(random: Random, total: number): Float32Array {
    assert(typeof random === 'function', 'the random source is not a function');
    assert(total > 0, 'the number of samples is not positive');

    const noise = new Float32Array(total);

    for (let index = 0; index < total; index += 1) noise[index] = 2 * random() - 1;

    return noise;
}
