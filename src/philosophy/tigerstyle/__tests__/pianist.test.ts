import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import { BEAT } from '../band/groove';
import { Pianist } from '../band/pianist';
import { load_scene } from '../scenes';
import { PIANO } from '../scenes/biodigital-jazz/parts';
import { ANSWERED, PLAYED } from '../scenes/primary-colors/parts';
import { list_strains, read_bends } from './arms';
import { list_frames } from './chance';
import { create_library } from './fakes';
import { attend, list_struck, type Heard } from './heard';
import { find_within, read_tip } from './joints';
import { load_skin } from './skin';
import { find_room, pick_solid, read_places } from './solid';
import { play_run, read_cast } from './stage';
import { create_trace, find_leap, SUDDEN, type Trace } from './trace';
import address from '../scenes/power-of-ten/cast.bin?url';
import layout from '../scenes/power-of-ten/cast.json';
import type { Cast } from '../engine/cast';
import type { Side } from '../engine/figure';
import jazz from '../scenes/biodigital-jazz/score.json';
import colors from '../scenes/primary-colors/score.json';
import ten from './heard/power-of-ten.json';

const APART = 0.1;
const DIP = 0.09;
const EARLY = 0.08;
const FINE = 1 / 240;
const FRAME = 1 / 15;
const KEYS_WIDE = 45 * 0.235;
const KEY_WIDE = 0.235;
const LONG = 60_000;
const MIDDLE = 69;
const NEAR = 0.06;
const RELEASE = 0.12;
const SECONDS = 16;
const SETTLED = 0.1;
const SHARP_HIGH = 0.13;
const SIDES = Object.freeze(['Left', 'Right'] as const);
const SLOW = 1 / 30;
const TORSO = Object.freeze(['Hips', 'LowerBack', 'Spine', 'Spine1'] as const);
const WHITE = Object.freeze([0, 2, 4, 5, 7, 9, 11]);

const CONCERTS = Object.freeze([
    { cast: 1, notes: colors, page: 'primary-colors', step: 1, top: 7.3, voices: ['piano'] },
    { cast: 1, notes: colors, page: 'primary-colors', step: 2, top: 7.3, voices: ['piano'] },
    { cast: 3, notes: jazz, page: 'biodigital-jazz', step: 1, top: 7.3, voices: ['piano'] },
    { cast: 0, notes: ten, page: 'power-of-ten', step: 0, top: 0.3, voices: ['keys'] },
    { cast: 0, notes: ten, page: 'power-of-ten', step: 1, top: 0.3, voices: ['keys'] },
    {
        cast: 0,
        notes: ten,
        page: 'power-of-ten',
        step: 2,
        top: 0.3,
        voices: ['chords', 'melody'],
    },
]);

const library = create_library();
const skin = await load_skin(layout, address);

afterAll(() => { mock.restore(); });

function find_key(pitch: number): number {
    assert(Number.isInteger(pitch), 'the pitch is not an integer');

    const [low, high] = [Math.min(pitch, MIDDLE), Math.max(pitch, MIDDLE)];
    const passed = Array.from({ length: high - low }, (_, step) => low + step).filter(is_white);
    const away = pitch > MIDDLE ? passed.length : -passed.length;
    const x = -(is_white(pitch) ? away : away - 0.5) * KEY_WIDE;
    assert(Math.abs(x) < KEYS_WIDE / 2, 'the key is outside of the keyboard');

    return x;
}

function create_traces(): readonly (readonly Trace[])[] {
    return SIDES.map(() => Array.from({ length: 5 }, create_trace));
}

function is_sounding({ late, long }: Heard, held: boolean): boolean {
    assert(Number.isFinite(late), 'the time since the start of the note is not finite');
    assert(long >= 0, 'the duration of the note is negative');

    return late > -EARLY && (held || late < long + RELEASE);
}

function is_white(pitch: number): boolean {
    assert(Number.isInteger(pitch), 'the pitch is not an integer');
    assert(pitch >= 0, 'the pitch is negative');

    return WHITE.includes(pitch % 12);
}

function is_lower_arm(lead: string, side: Side): boolean {
    assert(lead.length > 0, 'the bone name is empty');
    assert(side.length > 0, 'the side is empty');

    return ['ForeArm', 'Hand', 'Twist'].some((part) => lead === side + part);
}

function list_hops(
    traces: readonly (readonly Trace[])[],
    cast: Cast,
    time: number,
): readonly string[] {
    assert(traces.length === SIDES.length, 'the numbers of traces and hands differ');
    assert(cast.layout.rigs !== undefined, 'the cast of the pianist has no rigs');
    assert(time >= 0, 'the time is negative');

    return SIDES.flatMap((side, hand) => at(traces, hand).flatMap((trace, finger) => {
        const hop = find_leap(trace, read_tip(cast, '', side, finger));
        const hops = time > SETTLED && hop > SUDDEN;

        return hops ? [`${side} ${finger} by ${hop.toFixed(2)} at ${time.toFixed(2)}`] : [];
    }));
}

test('the arm joints of the pianist remain within their limits on all steps', async () => {
    const scene = await load_scene('power-of-ten', library);
    const strains: string[] = [];
    let started = 0;

    for (const step of scene.stills.keys()) {
        started = play_run(scene, { frame: SLOW, seconds: SECONDS, started, step }, (picture) => {
            for (const side of SIDES) {
                strains.push(...list_strains(read_bends(read_cast(picture, 0), '', side)));
            }
        });
    }

    expect(strains).toEqual([]);
}, LONG);

test('the lower arms of the pianist do not touch the torso', async () => {
    const scene = await load_scene('power-of-ten', library);
    let started = 0;

    for (const step of scene.stills.keys()) {
        started = play_run(scene, { frame: 0.4, seconds: SECONDS, started, step }, (picture) => {
            const places = read_places(read_cast(picture, 0), skin);
            const torso = pick_solid(skin, places, (lead) => TORSO.some((part) => part === lead));

            for (const side of SIDES) {
                const arm = pick_solid(skin, places, (lead) => is_lower_arm(lead, side));

                expect([step, side, find_room(torso, arm, APART)]).toEqual([step, side, APART]);
            }
        });
    }
}, LONG);

describe('the finger movement of the pianist', () => {
    test('has no jumps on the power-of-ten page', async () => {
        const scene = await load_scene('power-of-ten', library);
        const hops: string[] = [];
        let started = 0;

        for (const step of scene.stills.keys()) {
            const run = { frame: FINE, seconds: SECONDS, started, step };
            const traces = create_traces();

            started = play_run(scene, run, (picture, since) => {
                hops.push(...list_hops(traces, read_cast(picture, 0), since));
            });
        }

        expect(hops).toEqual([]);
    }, LONG);

    test.each([
        ['during the song on primary-colors', PLAYED.piano],
        ['during the answers on primary-colors', ANSWERED.piano],
        ['on biodigital-jazz', PIANO],
    ] as const)('has no jumps in the band, %s', async (_, hands) => {
        const player = await Pianist.load(library);
        const hops: string[] = [];
        const traces = create_traces();

        for (const time of list_frames(hands.Left.every, FINE)) {
            const music = { beat: time / BEAT, energy: 1, grown: 1, light: 1, time };
            player.play(music, { hands, time });
            hops.push(...list_hops(traces, player.cast, time));
        }

        expect(hops).toEqual([]);
    }, LONG);
});

describe.each(CONCERTS)('the piano on step $step of $page', (concert) => {
    const { cast: index, notes, page, step, top, voices } = concert;

    test('the fingers press exactly the keys of the notes that are heard', async () => {
        const show = { frame: FRAME, notes, page, step, voices };
        const wrong: string[] = [];
        let struck = 0;

        const written = await attend(library, show, (picture, heard) => {
            const cast = read_cast(picture, index);
            const tips = SIDES.flatMap((side) => [0, 1, 2, 3, 4].map((finger): Vector => (
                find_within(cast, read_tip(cast, '', side, finger))
            )));

            for (const { name } of list_struck(heard)) {
                const pitch = Number(name);
                const high = top + (is_white(pitch) ? 0 : SHARP_HIGH);
                struck += 1;

                if (tips.some(([x, y, z]) => (
                    Math.abs(x - find_key(pitch)) < NEAR && Math.abs(y - high) < DIP && z > 2.77
                ))) continue;

                wrong.push(`${name} is heard at ${picture.clock.toFixed(2)} and not played`);
            }

            const held = page === 'power-of-ten' && step === 0;
            const sounding = heard.filter((note) => is_sounding(note, held));

            for (const [x, y] of tips) {
                if (y > top + DIP) continue;
                if (sounding.some(({ name }) => (
                    Math.abs(find_key(Number(name)) - x) < KEY_WIDE * 0.4
                ))) continue;

                wrong.push(`${x.toFixed(2)} is only played at ${picture.clock.toFixed(2)}`);
            }
        });

        expect(struck).toBeGreaterThanOrEqual(written);
        expect(wrong).toEqual([]);
    }, LONG);
});
