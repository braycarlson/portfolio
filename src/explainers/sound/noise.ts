import { smooth } from '@/explainers/engine/easing';
import { assert } from '@/utils/assert';
import { filter_samples, type Filter } from './filters';
import { count_samples, SAMPLE_RATE } from './samples';
import type { Random } from '@/explainers/engine/random';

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
    assert(typeof random === 'function', 'a waver needs a source of chance');
    assert(seconds > 0, 'a waver takes time');

    const total = Math.ceil(seconds * FLUTTER_HERTZ) + 2;
    const heights = create_noise(random, total);

    function waver_at(clock: number): number {
        assert(clock >= 0, 'nothing sounds before the start');

        const place = clock * FLUTTER_HERTZ;
        const index = Math.min(Math.floor(place), total - 2);
        const [from, to] = [heights[index] ?? 0, heights[index + 1] ?? 0];
        const height = from + (to - from) * smooth(0, 1, place - index);
        assert(Math.abs(height) <= 1, 'a waver stays between two heights');

        return height;
    }

    return waver_at;
}

function measure_level(samples: Float32Array): number {
    assert(samples.length > 0, 'silence has no level');

    let sum = 0;

    for (const sample of samples) sum += sample ** 2;

    const level = Math.sqrt(sum / samples.length);
    assert(level > 0, 'nothing is left of the noise');

    return level;
}

export function add_burst(target: Float32Array, random: Random, burst: Burst): void {
    assert(target.length > 0, 'there is nothing to mix into');
    assert(typeof random === 'function', 'noise needs a source of chance');
    assert(Math.min(burst.attack, burst.fade) > 0, 'a burst swells and fades');

    const { attack, fade, filters, flutter = 0, gain, start = 0 } = burst;
    assert(Math.abs(flutter - 0.5) <= 0.5, 'a burst flutters by a share of its height');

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
    assert(typeof random === 'function', 'noise needs a source of chance');
    assert(total > 0, 'there is no noise without samples');

    const noise = new Float32Array(total);

    for (let index = 0; index < total; index += 1) noise[index] = 2 * random() - 1;

    return noise;
}
