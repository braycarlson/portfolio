import { afterAll, describe, expect, mock, test } from 'bun:test';
import {
    at,
    distance,
    dot,
    normalize,
    subtract,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { Trumpeter } from '../band/trumpeter';
import { create_library } from './fakes';
import { find_rig, read_fixed, read_joint, read_tip } from './joints';
import layout from '../band/trumpeter.json';

const ARM_REACH = 0.94;
const BEATS = Object.freeze(Array.from({ length: 64 }, (_, index) => index * 0.27));
const CAP_WIDE = 0.24;
const VALVES = Object.freeze([0, 1, 2] as const);
const WRIST_MOST = 50;

const player = await Trumpeter.load(create_library());

afterAll(() => { mock.restore(); });

function read_cap(valve: number): Vector {
    assert(valve < VALVES.length, 'a trumpet has three valves');

    const [x = 0, y = 0, z = 0] = at(layout.horn.valves, valve);

    return read_fixed(player.cast, `horn_valve_${valve}`, [x, y, z]);
}

describe.each([0, 0.5, 1])('with the horn raised by %d', (energy) => {
    test.each(VALVES)('a fingertip rests on valve %d', (valve) => {
        for (const beat of BEATS) {
            player.play({ beat, energy, grown: 1, light: 1, time: beat / 2 });
            const tip = read_tip(player.cast, '', 'Right', valve + 1);

            expect(distance(tip, read_cap(valve))).toBeLessThan(CAP_WIDE);
        }
    });

    test('the arm on the valves is neither stretched out nor bent at the wrist', () => {
        const { names, rest } = find_rig(player.cast, '');
        const [upper, elbow, wrist] = ['RightArm', 'RightForeArm', 'RightHand'].map((name) => (
            at(rest, names.indexOf(name))
        ));
        assert(elbow !== undefined, 'an arm has an elbow');

        const long = distance(upper ?? elbow, elbow) + distance(elbow, wrist ?? elbow);

        for (const beat of BEATS) {
            player.play({ beat, energy, grown: 1, light: 1, time: beat / 2 });
            const [shoulder, bent, hand, knuckle] = [
                read_joint(player.cast, '', 'RightArm'),
                read_joint(player.cast, '', 'RightForeArm'),
                read_joint(player.cast, '', 'RightHand'),
                read_joint(player.cast, '', 'RightFinger31'),
            ];
            const [lower, palm] = [subtract(hand, bent), subtract(knuckle, hand)].map(normalize);
            const turned = Math.acos(dot(lower ?? hand, palm ?? hand)) * 180 / Math.PI;

            expect(distance(shoulder, hand)).toBeLessThan(long * ARM_REACH);
            expect(turned).toBeLessThan(WRIST_MOST);
        }
    });
});
