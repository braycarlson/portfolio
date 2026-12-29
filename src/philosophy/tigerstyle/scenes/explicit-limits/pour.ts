import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { add, at, is_vector, normalize, type Vector } from '@/philosophy/engine/vector';
import type { Ink } from '../../engine/ink';

const AMBER = 0;
const COLUMNS = Object.freeze([-82, -64, -46, -28, -10, 8, 26, 44, 62, 80] as const);
const CREAM = 2;
const DROPS = 8;
const EYE: Vector = normalize([-0.10, 0.18, 1]);
const HONEY = 7;
const LIQUID = 0;
const SPLASH = 2;
const STRANDS = Object.freeze([
    Object.freeze({ tone: AMBER, width: 0.66 }),
    Object.freeze({ tone: CREAM, width: 0.16 }),
    Object.freeze({ tone: HONEY, width: 0.30 }),
]);
const STREAM = 1;

export const EMPTY = 1.45;

export interface Drink {
    readonly level: number;
    readonly middle: Vector;
    readonly slosh: number;
}

export interface Fall {
    readonly from: number;
    readonly level: number;
    readonly mouth: Vector;
    readonly to: number;
}

export function paint_drink(ink: Ink, { level, middle, slosh }: Drink, time: number): void {
    assert(ink !== null, 'the ink is null');
    assert(level >= EMPTY, 'the level is below the level of an empty glass');
    assert(is_vector(middle), 'the glass position is not a valid vector');
    assert(Number.isFinite(slosh), 'the slosh angle is not finite');
    assert(Number.isFinite(time), 'the time is not finite');

    if (level < EMPTY + 0.05) return;

    const calm = smooth(0, 1, level - EMPTY);

    for (const [index, degrees] of COLUMNS.entries()) {
        const angle = degrees * Math.PI / 180;
        const [x, z] = [Math.sin(angle), Math.cos(angle)];
        const wave = 0.06 * Math.sin(time * 5.2 + index * 1.7);
        const top = level + (wave + x * slosh) * calm - 0.10;

        ink.lay({
            facing: normalize([x * 0.7 + EYE[0] * 0.3, 0.08, z * 0.7 + 0.3]),
            group: LIQUID,
            seed: 0.13 * index + 0.05,
            tone: index % 4 === 1 ? HONEY : AMBER,
            width: index % 3 === 0 ? 0.66 : 0.78,
        }, (share) => {
            const y = mix(top, EMPTY - 0.05, share);
            const reach = 2.62 + y * 0.055;

            return add(middle, [x * reach, y, z * reach]);
        });
    }

    paint_surface(ink, { level, middle, slosh: slosh * calm }, time);
}

export function paint_stream(ink: Ink, { from, level, mouth, to }: Fall, time: number): void {
    assert(ink !== null, 'the ink is null');
    assert(from <= to, 'the start of the stream is after its end');
    assert(level >= EMPTY, 'the level is below the level of an empty glass');
    assert(is_vector(mouth), 'the position of the bottle mouth is not a valid vector');
    assert(Number.isFinite(time), 'the time is not finite');

    for (const [strand, { tone, width }] of STRANDS.entries()) {
        ink.lay({
            facing: EYE,
            group: STREAM,
            seed: 0.2 + strand * 0.3,
            taper: [1, 0.55],
            tone,
            width,
        }, (share) => {
            const fallen = mix(from, to, share);
            const swirl = Math.sin(fallen * 9 + time * 8 + strand * 2.1);
            const twist = 0.13 * swirl * (0.3 + fallen);

            return [
                mix(mouth[0], -0.2, Math.sqrt(fallen)) + twist,
                mix(mouth[1], level, fallen),
                mouth[2] + 0.1 * strand,
            ];
        });
    }

    if (to >= 1) paint_splash(ink, level, time);
}

function paint_splash(ink: Ink, level: number, time: number): void {
    assert(ink !== null, 'the ink is null');
    assert(level >= EMPTY, 'the level is below the level of an empty glass');
    assert(Number.isFinite(time), 'the time is not finite');

    for (let index = 0; index < DROPS; index += 1) {
        const turns = time * 2.1 + index * 0.381;
        const age = turns % 1;
        const side = Math.sin(index * 4.7 + Math.floor(turns) * 2.3);

        ink.lay({
            facing: EYE,
            group: SPLASH,
            seed: index * 0.13,
            tone: HONEY,
            width: 0.17 * (1 - age * 0.6),
        }, (share) => {
            const spent = age + share * 0.10;

            return [
                0.15 + side * (0.4 + spent * 1.9),
                level + 0.1 + spent * 3.4 - spent * spent * 4.6,
                0.6 + 0.8 * Math.cos(index * 3.1),
            ];
        });
    }
}

function paint_surface(ink: Ink, { level, middle, slosh }: Drink, time: number): void {
    assert(ink !== null, 'the ink is null');
    assert(level >= EMPTY, 'the level is below the level of an empty glass');
    assert(is_vector(middle), 'the glass position is not a valid vector');
    assert(Number.isFinite(slosh), 'the slosh angle is not finite');
    assert(Number.isFinite(time), 'the time is not finite');

    const reach = 2.68 + level * 0.055;

    for (const [index, width] of [0.27, 0.15].entries()) {
        const [from, long] = at([[-94, 188], [94, 172]] as const, index);

        ink.lay({
            facing: EYE,
            group: LIQUID,
            seed: 0.31 + width,
            tone: HONEY,
            width,
        }, (share) => {
            const angle = (from + long * share) * Math.PI / 180;
            const ripple = 0.04 * Math.sin(time * 6 + angle * 3);
            const side = Math.sin(angle);

            return add(middle, [
                side * reach,
                level + ripple + side * slosh,
                Math.cos(angle) * reach,
            ]);
        });
    }
}
