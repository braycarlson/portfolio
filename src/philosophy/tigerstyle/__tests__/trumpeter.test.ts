import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import {
    at,
    distance,
    dot,
    normalize,
    subtract,
    type Vector,
} from '@/philosophy/engine/vector';
import { write_line } from '../band/score';
import { Trumpeter } from '../band/trumpeter';
import { create_library } from './fakes';
import { attend, list_struck } from './heard';
import { find_rig, find_within, read_fixed, read_joint, read_tip } from './joints';
import { read_cast } from './stage';
import layout from '../band/trumpeter.json';
import jazz from '../scenes/biodigital-jazz/score.json';
import choices from '../scenes/dimensionality/score.json';
import colors from '../scenes/primary-colors/score.json';

const ARM_REACH = 0.94;
const BEATS = Object.freeze(Array.from({ length: 64 }, (_, index) => index * 0.27));
const CAP_WIDE = 0.24;
const DROPS = Object.freeze([2, 1, 3] as const);
const FRAME = 1 / 15;
const HARMONICS = Object.freeze([58, 65, 70, 74, 77, 80, 82]);
const LONG = 60_000;
const PUSHED = 0.19;
const VALVES = Object.freeze([0, 1, 2] as const);
const WRIST_MOST = 50;

const CHART: Readonly<Record<number, string>> = Object.freeze({
    62: '12',
    63: '1',
    64: '2',
    65: '',
    66: '23',
    67: '12',
    68: '1',
    69: '2',
    70: '',
    71: '12',
    72: '1',
    73: '2',
    74: '',
    75: '1',
    76: '2',
    77: '',
    78: '23',
    79: '12',
});

const CONCERTS = Object.freeze([
    { cast: 3, notes: colors, page: 'primary-colors', step: 1, voice: 'trumpet' },
    { cast: 3, notes: colors, page: 'primary-colors', step: 2, voice: 'trumpet' },
    { cast: 5, notes: jazz, page: 'biodigital-jazz', step: 1, voice: 'trumpet' },
    { cast: 0, notes: choices, page: 'dimensionality', step: 0, voice: 'lead' },
    { cast: 0, notes: choices, page: 'dimensionality', step: 1, voice: 'lead' },
    { cast: 0, notes: choices, page: 'dimensionality', step: 2, voice: 'lead' },
]);

const SCALE = write_line(Object.keys(CHART).map(Number).map((pitch, index) => ({
    finger: 0,
    force: 0.6,
    from: index * 0.5,
    long: 0.4,
    pitch,
})), Object.keys(CHART).length * 0.5);

const library = create_library();
const player = await Trumpeter.load(library);

afterAll(() => { mock.restore(); });

function play(beat: number, energy: number): void {
    assert(beat >= 0, 'the beat is negative');
    assert(energy <= 1, 'the energy is greater than 1');

    const time = beat / 2;
    player.play({ beat, energy, grown: 1, light: 1, time }, { line: SCALE, time });
}

function read_cap(valve: number): Vector {
    assert(valve < VALVES.length, 'the valve index is out of range');

    const [x = 0, y = 0, z = 0] = at(layout.horn.valves, valve);

    return read_fixed(player.cast, `horn_valve_${valve}`, [x, y, z]);
}

describe.each([0, 0.5, 1])('the trumpeter at an energy of %d', (energy) => {
    test.each(VALVES)('a fingertip rests on valve %d', (valve) => {
        for (const beat of BEATS) {
            play(beat, energy);
            const tip = read_tip(player.cast, '', 'Right', valve + 1);

            expect(distance(tip, read_cap(valve))).toBeLessThan(CAP_WIDE);
        }
    });

    test('the right arm is not fully extended and the wrist bends less than 50 degrees', () => {
        const { names, rest } = find_rig(player.cast, '');
        const [upper, elbow, wrist] = ['RightArm', 'RightForeArm', 'RightHand'].map((name) => (
            at(rest, names.indexOf(name))
        ));
        assert(elbow !== undefined, 'the position of the elbow is missing');

        const long = distance(upper ?? elbow, elbow) + distance(elbow, wrist ?? elbow);

        for (const beat of BEATS) {
            play(beat, energy);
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

describe.each(CONCERTS)('the trumpet on step $step of $page', (concert) => {
    const { cast: index, notes, page, step, voice } = concert;

    test('the pressed valves match the notes that are heard', async () => {
        const show = { frame: FRAME, notes, page, step, voices: [voice] };
        const wrong: string[] = [];
        let struck = 0;

        const written = await attend(library, show, (picture, heard) => {
            const cast = read_cast(picture, index);

            for (const { name } of list_struck(heard)) {
                const pitch = Number(name);
                const pressed = VALVES.map((valve) => {
                    const cap = read_fixed(cast, `horn_valve_${valve}`, [0, 0, 0]);

                    return find_within(cast, cap, 'horn')[1] / -PUSHED;
                });
                const down = VALVES.filter((valve) => at(pressed, valve) > 0.5);
                const drop = down.reduce((sum: number, valve) => sum + at(DROPS, valve), 0);
                const played = down.map((valve) => valve + 1).join('');
                const charted = page === 'dimensionality' || CHART[pitch] === played;
                const still = pressed.every((share) => Math.abs(share - Math.round(share)) < 0.05);
                const right = HARMONICS.includes(pitch + drop) && charted && still;
                struck += 1;

                if (right) continue;

                wrong.push(`${pitch} is heard at ${picture.clock.toFixed(2)} with ${played}`);
            }
        });

        expect(struck).toBeGreaterThanOrEqual(written);
        expect(wrong).toEqual([]);
    }, LONG);
});
