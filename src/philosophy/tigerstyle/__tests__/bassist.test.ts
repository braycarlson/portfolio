import { afterAll, describe, expect, mock, spyOn, test } from 'bun:test';
import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { at, distance, type Vector } from '@/philosophy/engine/vector';
import { Bassist } from '../band/bassist';
import { finger_bass } from '../band/fingerboard';
import { write_line } from '../band/score';
import { create_library } from './fakes';
import { attend, list_onsets, list_struck, type Heard } from './heard';
import { find_rig, find_within, read_joint, read_tip } from './joints';
import { load_skin } from './skin';
import { read_cast } from './stage';
import type { Cast } from '../engine/cast';
import type { Side } from '../engine/figure';
import walk from '../scenes/assertions/score.json';
import jazz from '../scenes/biodigital-jazz/score.json';
import colors from '../scenes/primary-colors/score.json';

const AFTER = 0.05;
const ARM_REACH = 0.96;
const BRIDGE = 5.06;
const FRAME = 1 / 15;
const LONG = 60_000;
const NUT = 14.99;
const NUMBERS = 16;
const OPEN = Object.freeze([28, 33, 38, 43]);
const TOUCHES = 0.14;

const CONCERTS = Object.freeze([
    { cast: 0, notes: walk, page: 'assertions', step: 0 },
    { cast: 2, notes: colors, page: 'primary-colors', step: 1 },
    { cast: 2, notes: colors, page: 'primary-colors', step: 2 },
    { cast: 2, notes: jazz, page: 'biodigital-jazz', step: 1 },
]);

interface Segment {
    readonly near: Vector;
    readonly past: Vector;
}

mock.module('@/philosophy/engine/surface', () => ({ load_skin }));

const library = create_library();
const player = await Bassist.load(library);

afterAll(() => {
    mock.restore();
});

function find_string(pitch: number): number {
    assert(pitch >= at(OPEN, 0), 'the pitch is below the lowest open string');
    assert(Number.isInteger(pitch), 'the pitch is not an integer');

    const string = OPEN.filter((open) => open <= pitch).length - 1;
    assert(string >= 0, 'the string index is negative');

    return string;
}

function read_painted(cast: Cast, string: number, high: number): Vector {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(string < OPEN.length, 'the string index is out of range');
    assert(high > BRIDGE, 'the height is not above the bridge');

    const [stroke] = cast.read_strokes(`string_${string}`);
    assert(stroke !== undefined, 'the painted stroke of the string is missing');

    const { lines } = stroke;
    const points = Array.from({ length: lines.length / NUMBERS }, (_, index): Vector => [
        at(lines, index * NUMBERS),
        at(lines, index * NUMBERS + 1),
        at(lines, index * NUMBERS + 2),
    ]);
    const slot = points.findIndex(([, y]) => y > high);
    assert(slot > 0, 'the stroke has no segment at this height');

    const { near, past }: Segment = { near: at(points, slot - 1), past: at(points, slot) };
    const share = (high - near[1]) / (past[1] - near[1]);

    return [mix(near[0], past[0], share), high, mix(near[2], past[2], share)];
}

function read_reached(cast: Cast, side: Side): number {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(side.length > 0, 'the side is empty');

    const { names, rest } = find_rig(cast, '');
    const joints = [`${side}Arm`, `${side}ForeArm`, `${side}Hand`];
    const places = joints.map((name) => at(rest, names.indexOf(name)));
    const held = joints.map((name) => read_joint(cast, '', name));
    const long = distance(at(places, 0), at(places, 1)) + distance(at(places, 1), at(places, 2));
    const reached = distance(at(held, 0), at(held, 2)) / long;
    assert(reached < 1.01, 'the reach exceeds the length of the arm');

    return reached;
}

function read_stopped(cast: Cast, { finger, name }: Heard): number {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(finger > 0, 'the finger index is not positive');
    assert(Number(name) > 0, 'the pitch of the note is not positive');

    const [, high] = find_within(cast, read_tip(cast, '', 'Left', finger), 'bass');
    const open = at(OPEN, find_string(Number(name)));
    const pitch = open + 12 * Math.log2((NUT - BRIDGE) / (high - BRIDGE));
    assert(pitch > open - 1, 'the stopped pitch is too far below the open string');

    return pitch;
}

describe.each(CONCERTS)('the bass on step $step of $page', ({ cast: index, notes, page, step }) => {
    test('is plucked on the string and stopped at the pitch of the audible note', async () => {
        const show = { frame: FRAME, notes, page, step, voices: ['bass'] };
        const wrong: string[] = [];
        let struck = 0;

        const written = await attend(library, show, (picture, heard) => {
            const cast = read_cast(picture, index);

            for (const { name } of list_onsets(heard)) {
                const string = find_string(Number(name));
                const tip = find_within(cast, read_tip(cast, '', 'Right', 1), 'bass');
                const away = distance(tip, read_painted(cast, string, tip[1]));

                if (away > TOUCHES) wrong.push(`${name} is plucked ${away.toFixed(2)} away`);
            }

            for (const note of list_struck(heard)) {
                const pitch = Number(note.name);
                const stopped = note.finger === 0
                    ? at(OPEN, find_string(pitch))
                    : read_stopped(cast, note);
                struck += 1;

                if (Math.abs(stopped - pitch) < 0.25) continue;

                wrong.push(`${pitch} is heard and ${stopped.toFixed(2)} is stopped`);
            }
        });

        expect(struck).toBeGreaterThanOrEqual(written);
        expect(wrong).toEqual([]);
    }, LONG);
});

describe('the bassist', () => {
    test('only the plucked string swings', () => {
        const notes = OPEN.map((pitch, index) => (
            { finger: 0, force: 0.8, from: index * 0.5, long: 0.45, pitch }
        ));
        const line = finger_bass(write_line(notes, OPEN.length * 0.5));
        const level = spyOn(player.cast, 'level');

        for (const [played, { from }] of notes.entries()) {
            level.mockClear();
            const time = from + AFTER;
            player.play({ beat: 0, energy: 1, grown: 1, light: 1, time }, { line, time });

            const swings = OPEN.map((_, string) => (
                level.mock.calls.find(([group]) => group === `string_${string}`)?.[1].swing ?? 0
            ));

            expect(swings.map((swing) => swing > 0)).toEqual(OPEN.map((_, own) => own === played));
        }

        level.mockRestore();
    });

    test('the arms are extended to less than 96 percent of their length', () => {
        const pitches = [29, 45, 31, 40, 33, 43, 36, 47];
        const notes = pitches.map((pitch, index) => (
            { finger: 1, force: 0.8, from: index * 0.5, long: 0.45, pitch }
        ));
        const stopped = notes.map((note) => (
            { ...note, finger: OPEN.includes(note.pitch) ? 0 : note.finger }
        ));
        const line = finger_bass(write_line(stopped, pitches.length * 0.5));

        for (let time = 0; time < line.every; time += 1 / 30) {
            const beat = time / 0.5;
            player.play({ beat, energy: 1, grown: 1, light: 1, time }, { line, time });

            expect(read_reached(player.cast, 'Left')).toBeLessThan(ARM_REACH);
            expect(read_reached(player.cast, 'Right')).toBeLessThan(ARM_REACH);
        }
    });
});
