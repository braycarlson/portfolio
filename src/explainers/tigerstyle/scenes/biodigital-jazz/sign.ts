import { clamp } from '@/explainers/engine/easing';
import { at, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { INK_FIELDS, type Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';
import layout from './cast.json';

const AHEAD: Vector = Object.freeze([0, 0, 1] as const);
const FIELD_KIND = 13;
const LEVELS = 14;
const LIGHT_MOST = 2.6;
const LIT_NONE = 0.05;
const POINTS = 16;
const ROUND = Math.PI * 2.5;
const SIZE = 0.44;
const TONES = 8;

export interface Lamp {
    readonly letter: number;
    readonly place: Vector;
    readonly share: number;
}

export interface Shine {
    readonly lit: number;
    readonly tone: number;
}

export const LAMPS: readonly Lamp[] = Object.freeze(layout.lamps.map((lamp) => {
    const [x = 0, y = 0, z = 0, share = 0, letter = 0] = lamp;

    return Object.freeze({ letter, place: Object.freeze([x, y, z] as const), share });
}));

export class Sign {
    public readonly ink: Ink;

    constructor(library: Library) {
        assert(library !== null, 'the lamps are drawn with live ink');

        const groups = Array.from({ length: LEVELS }, (_, level) => `level_${level}`);
        this.ink = library.ink('lamps', { points: POINTS, strokes: LAMPS.length }, groups);
        this.ink.clear();

        for (const [index, { place: [x, y, z] }] of LAMPS.entries()) {
            this.ink.lay({
                facing: AHEAD,
                group: 0,
                seed: index * 0.37 % 1,
                tone: 0,
                width: SIZE,
            }, (share) => [
                x + Math.cos(share * ROUND) * SIZE / 2,
                y + Math.sin(share * ROUND) * SIZE / 2,
                z,
            ]);
        }

        for (let level = 0; level < LEVELS; level += 1) {
            const share = level / (LEVELS - 1);
            const light = LIT_NONE + LIGHT_MOST * share ** 1.6;
            this.ink.level(`level_${level}`, { light });
        }
    }

    public show(shines: readonly Shine[]): void {
        assert(shines.length === LAMPS.length, 'every lamp is told how bright it is');

        const { lines } = this.ink;

        for (let index = 0; index < shines.length; index += 1) {
            const { lit, tone } = at(shines, index);
            const level = Math.round(clamp(lit, 0, 1) * (LEVELS - 1));
            const first = index * POINTS * INK_FIELDS + FIELD_KIND;

            for (let point = 0; point < POINTS; point += 1) {
                lines[first + point * INK_FIELDS] = tone + level * TONES;
            }
        }

        this.ink.fill(LAMPS.length);
    }
}
