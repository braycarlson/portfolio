import { smooth } from '@/explainers/engine/easing';
import { assert } from '@/utils/assert';
import { count_samples, SAMPLE_RATE } from './samples';

const FAINT = 1e-6;
const SILENT = 1e-3;

export interface Bend {
    readonly attack: number;
    readonly fade: number;
    readonly from: number;
    readonly gain: number;
    readonly glide: number;
    readonly start?: number;
    readonly to: number;
}

export interface Mode {
    readonly gain: number;
    readonly hertz: number;
    readonly phase?: number;
    readonly ring: number;
    readonly start?: number;
}

export function add_bend(target: Float32Array, bend: Bend): void {
    assert(target.length > 0, 'there is nothing to mix into');
    assert(bend.gain > 0, 'a bend can be heard');

    const { attack, fade, from, gain, glide, start = 0, to } = bend;
    assert(Math.min(attack, fade, from, glide, to) > 0, 'a bend has a pitch and takes time');

    const first = count_samples(start);
    const rising = count_samples(attack);
    let turn = 0;

    for (let index = first; index < target.length; index += 1) {
        const late = (index - first) / SAMPLE_RATE;
        const left = Math.exp(-late / fade);

        if (left < FAINT) return;

        const hertz = to + (from - to) * Math.exp(-late / glide);
        const swell = smooth(0, Math.max(1, rising), index - first);
        turn += 2 * Math.PI * hertz / SAMPLE_RATE;
        target[index] = (target[index] ?? 0) + gain * swell * left * Math.sin(turn);
    }
}

export function add_mode(target: Float32Array, mode: Mode, attack: number): void {
    assert(target.length > 0, 'there is nothing to mix into');
    assert(Math.min(mode.hertz, mode.ring) > 0, 'a mode has a pitch and rings for some time');
    assert(attack > 0, 'nothing rings at once');

    const { gain, hertz, phase = 0, ring, start = 0 } = mode;
    assert(start >= 0, 'nothing sounds before the start');

    const first = count_samples(start);
    const rising = Math.max(1, count_samples(attack));
    const left = SILENT ** (1 / (ring * SAMPLE_RATE));
    const turn = 2 * Math.PI * hertz / SAMPLE_RATE;
    const [across, along] = [left * Math.cos(turn), left * Math.sin(turn)];
    let [near, far] = [gain * Math.sin(phase), gain * Math.cos(phase)];
    const last = Math.min(target.length, first + count_samples(2 * ring));

    for (let index = first; index < last; index += 1) {
        const late = index - first;
        const swell = late < rising ? smooth(0, rising, late) : 1;
        target[index] = (target[index] ?? 0) + swell * near;
        [near, far] = [near * across + far * along, far * across - near * along];
    }
}
