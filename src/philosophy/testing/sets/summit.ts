import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import type { Halo, Lamp, Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';
import { plant_peaks } from './peaks';
import { build, sort_deep, type Thing } from './plants';

const FLAMES: readonly number[] = Object.freeze([-90, 99]);
const FLAME_HIGH = 126;
const FLAME_TINT: Vector = Object.freeze([1.30, 0.84, 0.42] as const);
const ROOM = 190;
const SINKS = 216;

export const GATE: Vector = Object.freeze([150, 0, -150] as const);

const THINGS: readonly Thing[] = Object.freeze([['gate', GATE]]);

export const SUMMIT: readonly Sprite[] = Object.freeze(build_summit());

export function bar(name: string, share: number, behind = 1): Sprite {
    assert(name.startsWith('bars') || name === 'grating', 'the name is not bars or grating');
    assert(share >= 0, 'the lowered share of the bars is negative');
    assert(share <= 1, 'the lowered share of the bars is greater than 1');
    assert(behind > 0, 'the distance behind the gate is not positive');

    const [x, y, z] = GATE;

    return {
        cast: 1,
        frame: find_thing('mountains', name),
        place: [x, y - Math.round(share * SINKS), z - behind],
        sheet: 'mountains',
    };
}

export function light_gate(): { halos: readonly Halo[]; lamps: readonly Lamp[] } {
    const [x, , z] = GATE;
    assert(FLAMES.length === 2, 'the gate does not have 2 flames');

    return {
        halos: FLAMES.map((off) => ({
            place: [x + off, FLAME_HIGH, z + 3] as const,
            power: 0.42,
            size: 44,
            tint: FLAME_TINT,
        })),

        lamps: FLAMES.map((off) => ({
            place: [x + off, FLAME_HIGH, z + 34] as const,
            reach: 330,
            tint: FLAME_TINT,
        })),
    };
}

function build_summit(): Sprite[] {
    const [gate_x, , gate_z] = GATE;

    const plants = plant_peaks(73).filter(({ place: [x, y, z] }) => (
        y > 0 || Math.abs(x - gate_x) > ROOM || z < gate_z - ROOM || z > 0
    ));

    assert(at(plants, 0).sheet === 'mountains', 'the sheet of the first plant is not mountains');

    return sort_deep([...plants, ...build('mountains', THINGS, 1)]);
}
