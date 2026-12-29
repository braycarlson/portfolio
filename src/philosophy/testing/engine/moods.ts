import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import { normalize, type Pair } from '@/philosophy/engine/vector';
import type { Four, Mood } from './moment';

const BRIGHT = 0.25;
const DIM = 0.7;

export const DUSK: Mood = Object.freeze({
    beam: [0.30, 0.52, 0.66, 0.06] as const,
    bloom: 0.62,
    calm: [0.86, 0.88] as const,
    dapple: [512, 0.80, 0.42, 0.80] as const,
    exposure: 1.12,
    far: [0.34, 0.58, 0.72, 34] as const,
    fog: [0.014, 0.062, 0.092, 0.00066] as const,
    fog_reach: [1600, 0.86, 170, 0.7] as const,
    glow: [3.0, 1.75, 0.70] as const,
    lamp: 1,
    mist: [0.014, 0.062, 0.092, 0.10] as const,
    quiet: [0.80, 0.74] as const,
    rich: 1.16,
    shadow: [0.002, 0.007, 0.013] as const,
    sky: [0.17, 0.27, 0.37] as const,
    soil: [0.08, 0.11, 0.16] as const,
    sun: normalize([-0.62, 0.68, 0.42]),
    sun_tint: [0.30, 0.46, 0.62] as const,
    vignette: 0.85,
});

export const GLOW: Mood = Object.freeze({
    beam: [0.24, 0.62, 0.78, 0.10] as const,
    bloom: 0.62,
    calm: [0.86, 0.90] as const,
    dapple: [512, 0.5, 0.42, 0.80] as const,
    exposure: 1.12,
    far: [0.40, 0.54, 0.76, 75] as const,
    fog: [0.012, 0.050, 0.100, 0.00046] as const,
    fog_reach: [1600, 0.80, 170, 0.8] as const,
    glow: [2.0, 1.6, 1.4] as const,
    lamp: 1,
    mist: [0.012, 0.050, 0.100, 0.10] as const,
    quiet: [0.82, 0.76] as const,
    rich: 1.16,
    shadow: [0.003, 0.006, 0.016] as const,
    sky: [0.130, 0.185, 0.350] as const,
    soil: [0.08, 0.08, 0.18] as const,
    sun: normalize([-0.35, 0.80, 0.42]),
    sun_tint: [0.15, 0.29, 0.45] as const,
    vignette: 0.85,
});

export const MORNING: Mood = Object.freeze({
    beam: [1.0, 0.86, 0.58, 0.10] as const,
    bloom: 0.22,
    calm: [0.64, 0.68] as const,
    dapple: [512, 0.34, 0.42, 0.78] as const,
    exposure: 1.0,
    far: [0.86, 0.88, 0.92, 83] as const,
    fog: [0.46, 0.64, 0.80, 0.00014] as const,
    fog_reach: [1720, 0.70, 170, 0.6] as const,
    glow: [1.5, 1.05, 0.50] as const,
    lamp: 0.16,
    mist: [0.40, 0.45, 0.48, 0.20] as const,
    quiet: [0.78, 0.76] as const,
    rich: 1.14,
    shadow: [0.004, 0.006, 0.014] as const,
    sky: [0.17, 0.23, 0.38] as const,
    soil: [1.18, 0.98, 0.74] as const,
    sun: normalize([0.66, 0.62, -0.42]),
    sun_tint: [1.55, 1.24, 0.78] as const,
    vignette: 0.42,
});

export const NIGHT: Mood = Object.freeze({
    beam: [0.34, 0.50, 0.86, 0.05] as const,
    bloom: 0.55,
    calm: [0.90, 0.95] as const,
    dapple: [512, 0.25, 0.42, 0.80] as const,
    exposure: 1.10,
    far: [0.70, 0.76, 0.92, 138] as const,
    fog: [0.036, 0.060, 0.190, 0.00034] as const,
    fog_reach: [1700, 0.62, 150, 0.45] as const,
    glow: [3.0, 1.75, 0.72] as const,
    lamp: 1,
    mist: [0.036, 0.060, 0.190, 0.12] as const,
    quiet: [0.84, 0.78] as const,
    rich: 1.14,
    shadow: [0.003, 0.005, 0.014] as const,
    sky: [0.105, 0.150, 0.340] as const,
    soil: [0.080, 0.095, 0.205] as const,
    sun: normalize([-0.50, 0.70, 0.45]),
    sun_tint: [0.17, 0.25, 0.50] as const,
    vignette: 0.8,
});

export const STORM: Mood = Object.freeze({
    ...MORNING,
    bloom: 0.44,
    calm: [0.70, 0.70] as const,
    dapple: [512, 0, 0.42, 0.78] as const,
    far: [0.27, 0.23, 0.215, 83] as const,
    fog: [0.070, 0.095, 0.128, 0.00050] as const,
    fog_reach: [1640, 0.80, 200, 0.6] as const,
    glow: [2.8, 1.7, 0.7] as const,
    lamp: 1,
    mist: [0.070, 0.095, 0.128, 0.20] as const,
    quiet: [0.82, 0.80] as const,
    rich: 1.06,
    sky: [0.13, 0.18, 0.27] as const,
    soil: [0.17, 0.21, 0.27] as const,
    sun_tint: [0.05, 0.06, 0.08] as const,
    vignette: 0.75,
});

export const SUNSET: Mood = Object.freeze({
    ...MORNING,
    bloom: 0.40,
    calm: [0.66, 0.64] as const,
    far: [1.02, 0.62, 0.48, 83] as const,
    fog: [0.60, 0.33, 0.24, 0.00020] as const,
    glow: [2.6, 1.6, 0.66] as const,
    lamp: 0.75,
    mist: [0.40, 0.24, 0.20, 0.30] as const,
    quiet: [0.72, 0.78] as const,
    sky: [0.15, 0.13, 0.27] as const,
    soil: [0.86, 0.56, 0.42] as const,
    sun: normalize([0.84, 0.40, -0.40]),
    sun_tint: [1.70, 0.86, 0.38] as const,
    vignette: 0.6,
});

export function find_need({ lamp }: Mood): number {
    assert(lamp >= 0, 'the brightness of the lamps is negative');
    assert(BRIGHT < DIM, 'the limit BRIGHT is not less than the limit DIM');

    return smooth(BRIGHT, DIM, lamp);
}

export function mix_moods(from: Mood, to: Mood, share: number): Mood {
    assert(from.exposure > 0, 'the exposure of the first mood is not positive');
    assert(to.exposure > 0, 'the exposure of the second mood is not positive');
    assert(share >= 0, 'the share of the second mood is negative');
    assert(share <= 1, 'the share of the second mood is greater than 1');

    return {
        beam: mix_four(from.beam, to.beam, share),
        bloom: mix(from.bloom, to.bloom, share),
        calm: mix_pair(from.calm, to.calm, share),
        dapple: mix_four(from.dapple, to.dapple, share),
        exposure: mix(from.exposure, to.exposure, share),
        far: mix_four(from.far, to.far, share),
        fog: mix_four(from.fog, to.fog, share),
        fog_reach: mix_four(from.fog_reach, to.fog_reach, share),
        glow: mix_vector(from.glow, to.glow, share),
        lamp: mix(from.lamp, to.lamp, share),
        mist: mix_four(from.mist, to.mist, share),
        quiet: mix_pair(from.quiet, to.quiet, share),
        rich: mix(from.rich, to.rich, share),
        shadow: mix_vector(from.shadow, to.shadow, share),
        sky: mix_vector(from.sky, to.sky, share),
        soil: mix_vector(from.soil, to.soil, share),
        sun: normalize(mix_vector(from.sun, to.sun, share)),
        sun_tint: mix_vector(from.sun_tint, to.sun_tint, share),
        vignette: mix(from.vignette, to.vignette, share),
    };
}

function mix_four(from: Four, to: Four, share: number): Four {
    assert(from.every(Number.isFinite), 'a component of the first vector is not finite');
    assert(to.every(Number.isFinite), 'a component of the second vector is not finite');
    assert(share <= 1, 'the share of the second vector is greater than 1');

    return [
        mix(from[0], to[0], share),
        mix(from[1], to[1], share),
        mix(from[2], to[2], share),
        mix(from[3], to[3], share),
    ];
}

function mix_pair(from: Pair, to: Pair, share: number): Pair {
    assert(from.every(Number.isFinite), 'a component of the first pair is not finite');
    assert(to.every(Number.isFinite), 'a component of the second pair is not finite');
    assert(share <= 1, 'the share of the second pair is greater than 1');

    return [mix(from[0], to[0], share), mix(from[1], to[1], share)];
}
