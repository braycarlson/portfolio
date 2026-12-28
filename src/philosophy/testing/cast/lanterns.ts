import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { scale, type Vector } from '@/philosophy/engine/vector';
import type { Part } from '../engine/parts';
import { find_thing, type SheetName } from '../engine/sheets';

const LEAN = 5 * Math.PI / 180;
const LIT_LEAST = 0.02;
const LONG = 30;
const REACH = 330;
const SIZE = 105;

export const LEANS = 6;
export const RED: Vector = Object.freeze([1.7, 0.30, 0.20] as const);
export const WARM: Vector = Object.freeze([1.35, 0.78, 0.32] as const);

export const OUT = Object.freeze<Light>({ color: 'grey', share: 0 });

export type Color = 'grey' | 'red' | 'warm';
export type Kind = 'drop' | 'oval' | 'round' | 'wide';

export interface Light {
    readonly color: Color;
    readonly share: number;
}

export interface Lantern extends Light {
    readonly kind: Kind;
    readonly lean?: number;
    readonly place: Vector;
    readonly time: number;
}

export function flicker(time: number, seed: number): number {
    assert(time >= 0, 'time ran backwards');
    assert(Number.isFinite(seed), 'the lantern has no seed');

    return 1 + 0.05 * Math.sin(time * 5.3 + seed);
}

export function flare(color: Color, since: number): Light {
    assert(color !== 'grey', 'a grey lantern gives no light');
    assert(Number.isFinite(since), 'the lantern never lights up');

    if (since < 0) return OUT;

    return { color, share: smooth(0, 0.35, since) * (1.5 - 0.5 * smooth(0.2, 0.9, since)) };
}

export function hang({ color, kind, lean = 0, place, share, time }: Lantern): Part {
    assert(color.length > 0, 'a lantern has a color');
    assert(kind.length > 0, 'a lantern has a shape');
    assert(lean <= LEANS, 'the wind is too strong');
    assert(place[1] > 0, 'a lantern hangs above the ground');
    assert(share >= 0, 'light is never negative');
    assert(time >= 0, 'time ran backwards');

    const [x, y, z] = place;
    const angle = lean * LEAN;
    const lit = color === 'grey' ? 0 : share * flicker(time, x + z);
    const tint = color === 'red' ? RED : WARM;
    const middle: Vector = [x - Math.sin(angle) * LONG, y - Math.cos(angle) * LONG, z + 6];
    const name = `lantern-${kind}-${color}`;
    const sheet = lean > 0 ? 'storm' : 'common';

    const sprites = [{
        cast: 0,
        frame: find_thing(sheet, lean > 0 ? `${name}-${lean}` : name),
        glow: lit,
        place,
        sheet: sheet as SheetName,
    }];

    if (lit < LIT_LEAST) return { sprites };

    return {
        halos: [{ place: middle, power: 0.13 * lit, size: SIZE, tint }],
        lamps: [{ place: middle, reach: REACH, tint: scale(tint, lit) }],
        sprites,
    };
}
