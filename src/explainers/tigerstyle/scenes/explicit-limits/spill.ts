import { mix, smooth } from '@/explainers/engine/easing';
import { normalize, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import type { Ink } from '../../engine/ink';

export const DRAIN_LONG = 0.95;

const AMBER = 0;
const BEND = 1.1;
const DRAIN_PACE = 26;
const EDGE = 9.12;
const FALL_LONG = 0.15;
const GLASS_FOOT = 2.98;
const GLASS_RIM = 3.44;
const GLASS_TALL = 7.62;
const HONEY = 7;
const RINGS = 9;
const SPILL = 3;

export interface Spill {
    readonly drained: number;
    readonly spent: number;
    readonly time: number;
}

interface Run {
    readonly angle: number;
    readonly delay: number;
    readonly far: number;
    readonly width: number;
}

const RUNS: readonly Run[] = Object.freeze([
    { angle: -86, delay: 0.55, far: 2.2, width: 0.34 },
    { angle: -64, delay: 0.10, far: 3.4, width: 0.52 },
    { angle: -41, delay: 0.75, far: 2.6, width: 0.30 },
    { angle: -24, delay: 0.00, far: 16, width: 0.62 },
    { angle: -3, delay: 0.95, far: 3.0, width: 0.26 },
    { angle: 14, delay: 0.35, far: 14.5, width: 0.50 },
    { angle: 34, delay: 0.62, far: 17.5, width: 0.40 },
    { angle: 58, delay: 0.18, far: 3.0, width: 0.56 },
    { angle: 82, delay: 0.85, far: 2.0, width: 0.32 },
]);

const UPWARD: Vector = normalize([0, 1, 0.28]);

export function paint_spill(ink: Ink, { drained, spent, time }: Spill): void {
    assert(ink !== null, 'there is nothing to spill');
    assert(drained >= 0, 'nothing drains before the glass is gone');
    assert(spent >= 0, 'a spill starts before it runs');
    assert(Number.isFinite(time), 'the time is not a number');

    if (spent <= 0) return;

    const from = read_drained(drained);
    paint_puddle(ink, spent, drained);

    for (const [index, run] of RUNS.entries()) {
        const late = spent - run.delay;

        if (late <= 0.03) continue;

        const down = GLASS_TALL + run.far;
        const long = Math.min(9.5 * late + 2 * late ** 2, 9 + 1.7 * late, down);
        const crooked = 0.10 * Math.sin(time * 1.3 + index);

        if (long - from < 0.05) continue;

        ink.lay({
            facing: normalize([Math.sin(run.angle * Math.PI / 180) * 0.6, 0.18, 1]),
            group: SPILL,
            seed: 0.07 + index * 0.093,
            taper: [0.72, 1.12],
            tone: index % 3 === 1 ? HONEY : AMBER,
            width: run.width,
        }, (share) => follow(mix(from, long, share), run, crooked, index));

        if (long > 15.5) paint_drops(ink, run, index, time);
    }
}

function follow(run: number, { angle, far }: Run, crooked: number, index: number): Vector {
    assert(run >= 0, 'nothing runs uphill');
    assert(Number.isFinite(angle), 'a drip starts somewhere on the rim');
    assert(far > 0, 'a drip runs somewhere');
    assert(Number.isFinite(crooked), 'a drip wanders a little');
    assert(index >= 0, 'the drips are counted from zero');

    const radians = angle * Math.PI / 180;
    const wander = (0.10 * Math.sin(run * 1.1 + index * 2.3) + crooked) * smooth(0, 3, run);
    const straight = GLASS_TALL - BEND;

    if (run < straight) {
        const y = GLASS_TALL + 0.05 - run;
        const reach = mix(GLASS_FOOT, GLASS_RIM, y / GLASS_TALL);

        return [Math.sin(radians) * reach + wander, y, Math.cos(radians) * reach];
    }

    const out = run - straight;
    const turned = Math.min(out / BEND, Math.PI / 2);
    const flat = Math.max(0, out - BEND * Math.PI / 2);
    const ahead = far > 9 ? radians * (1 - smooth(0, 4, flat)) : radians;
    const reach = GLASS_FOOT + 0.06 + BEND * (1 - Math.cos(turned));
    const x = Math.sin(radians) * reach + Math.sin((radians + ahead) / 2) * flat * 0.8 + wander;
    const z = Math.cos(radians) * reach + Math.cos((radians + ahead) / 2) * flat;
    const y = BEND * (1 - Math.sin(turned)) + 0.07;

    if (z < EDGE - 0.35) return [x, y, z];

    const over = z - (EDGE - 0.35);
    const round = Math.min(over / 0.42, Math.PI / 2);
    const fall = Math.max(0, over - 0.42 * Math.PI / 2);

    return [x, 0.07 - 0.42 * (1 - Math.cos(round)) - fall, EDGE - 0.35 + 0.46 * Math.sin(round)];
}

function paint_drops(ink: Ink, run: Run, index: number, time: number): void {
    assert(ink !== null, 'there is nothing to spill');
    assert(run.far > 0, 'a drip runs somewhere');
    assert(index >= 0, 'the drips are counted from zero');
    assert(Number.isFinite(time), 'the time is not a number');

    const x = follow(16, run, 0, index)[0];

    for (const late of [0, 0.5]) {
        const age = (time * 0.62 + index * 0.37 + late) % 1;
        const y = -1.6 - age * age * 9;

        ink.lay({
            facing: [0, 0, 1],
            group: SPILL,
            seed: index * 0.21 + late,
            tone: HONEY,
            width: 0.24,
        }, (share) => [x, y - share * (0.35 + age * 0.5), EDGE + 0.12]);
    }
}

function paint_puddle(ink: Ink, spent: number, drained: number): void {
    assert(ink !== null, 'there is nothing to spill');
    assert(spent >= 0, 'a spill starts before it runs');
    assert(drained >= 0, 'nothing drains before the glass is gone');

    for (let ring = 0; ring < RINGS; ring += 1) {
        const ebbed = smooth(0.08 + ring * 0.03, 0.5 + ring * 0.05, drained);
        const share = smooth(0.7 + ring * 0.42, 2.4 + ring * 0.62, spent) * (1 - ebbed);

        if (share <= 0.01) continue;

        const middle = 8 * Math.sin(ring * 2.2);
        const half = (118 - ring * 4) * share;
        const reach = 3.05 + ring * 0.52;

        ink.lay({
            facing: UPWARD,
            group: SPILL,
            seed: 0.05 + ring * 0.107,
            tone: ring % 3 === 1 ? HONEY : AMBER,
            width: 0.66,
        }, (along) => {
            const degrees = middle - half + 2 * half * along;
            const angle = degrees * Math.PI / 180;
            const lobes = 0.055 * Math.sin(angle * 3 + 0.7) + 0.035 * Math.sin(angle * 7 + 2);
            const wide = reach * (1 + lobes * ring / RINGS * 1.8);

            return [
                Math.sin(angle) * wide * 1.06,
                0.05 + ring * 0.002,
                Math.cos(angle) * wide * (ring > 6 ? 0.96 : 1),
            ];
        });
    }
}

function read_drained(drained: number): number {
    assert(drained >= 0, 'nothing drains before the glass is gone');

    const fallen = GLASS_TALL * Math.min(1, drained / FALL_LONG) ** 2;
    const from = fallen + DRAIN_PACE * Math.max(0, drained - FALL_LONG);
    assert(from >= 0, 'nothing runs uphill');

    return from;
}
