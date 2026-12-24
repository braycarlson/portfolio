import { mix, smooth } from '@/explainers/engine/easing';
import { add, at, is_vector, scale, type Vector } from '@/explainers/engine/vector';
import { create_random } from '@/explainers/engine/random';
import { assert } from '@/utils/assert';
import type { Ink } from '../../engine/ink';

const FALL = 26;
const SPARK_LIFE = 0.42;
const SPARKS_COUNT = 16;
const SPARK_TONES = Object.freeze([0, 7, 2] as const);

interface Spark {
    readonly life: number;
    readonly way: Vector;
}

const SPARKS: readonly Spark[] = create_sparks();

const TONGUES = Object.freeze([
    Object.freeze({ from: -0.10, tall: 1, tone: 2, wide: 0.86 }),
    Object.freeze({ from: -0.02, tall: 0.78, tone: 7, wide: 0.58 }),
    Object.freeze({ from: 0.06, tall: 0.56, tone: 0, wide: 0.34 }),
]);

export const FLAME_STROKES = SPARKS_COUNT + TONGUES.length;

export interface Burning {
    readonly base: Vector;
    readonly high: number;
    readonly lean: Vector;
    readonly time: number;
}

export function paint_flame(ink: Ink, { base, high, lean, time }: Burning): void {
    assert(ink !== null, 'there is nothing to paint a flame with');
    assert(is_vector(base, lean), 'a flame burns somewhere');
    assert(high >= 0, 'a flame is never lower than nothing');
    assert(time >= 0, 'time ran backwards');

    if (high < 0.03) return;

    const sway = 0.10 * Math.sin(time * 7.3) + 0.05 * Math.sin(time * 17.1);

    for (const [index, { from, tall, tone, wide }] of TONGUES.entries()) {
        const long = high * tall;

        ink.lay({
            facing: [0, 0, 1],
            group: 0,
            seed: 0.3 + index * 0.21,
            tone,
            width: wide * Math.min(1.15, 0.45 + high * 0.34),
        }, (share) => {
            const bent = scale(lean, share * share * tall);

            return add(base, [
                bent[0] + sway * share ** 1.5 * high * 0.6,
                from + long * share + bent[1],
                0.10 + index * 0.06 + bent[2],
            ]);
        }, swell);
    }
}

export function paint_sparks(ink: Ink, from: Vector, late: number): void {
    assert(ink !== null, 'there is nothing to paint sparks with');
    assert(is_vector(from), 'sparks fly from somewhere');
    assert(Number.isFinite(late), 'the time is not a number');

    if (late < 0) return;

    for (const [index, { life, way }] of SPARKS.entries()) {
        if (late > life) continue;

        const left = 1 - late / life;

        ink.lay({
            facing: [0, 0, 1],
            group: 1,
            seed: index * 0.13,
            taper: [0.4, 1],
            tone: at(SPARK_TONES, index % SPARK_TONES.length),
            width: 0.16 * left + 0.03,
        }, (share) => {
            const when = Math.max(0, late - (1 - share) * 0.035);

            return add(from, [
                way[0] * when,
                way[1] * when - FALL * when * when,
                way[2] * when,
            ]);
        });
    }
}

function create_sparks(): readonly Spark[] {
    const random = create_random(31);

    const sparks = Array.from({ length: SPARKS_COUNT }, (): Spark => {
        const angle = mix(-0.6, 3.4, random());
        const speed = mix(9, 30, random());

        return {
            life: SPARK_LIFE * mix(0.45, 1, random()),
            way: [Math.cos(angle) * speed, Math.sin(angle) * speed + 3, mix(-3, 3, random())],
        };
    });
    assert(sparks.length === SPARKS_COUNT, 'a match throws a handful of sparks');

    return Object.freeze(sparks);
}

function swell(share: number): number {
    assert(share >= 0, 'a flame begins at the match');
    assert(share <= 1, 'a flame ends at its tip');

    const wide = mix(0.42, 1, smooth(0, 0.30, share)) * (1 - smooth(0.34, 1.02, share)) ** 0.8;
    assert(wide >= 0, 'a flame is never narrower than nothing');

    return wide;
}
