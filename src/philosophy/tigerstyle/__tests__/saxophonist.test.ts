import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { Saxophonist } from '../band/saxophonist';
import { write_line } from '../band/score';
import { create_library } from './fakes';
import { attend, list_struck } from './heard';
import { find_within, read_tip } from './joints';
import { load_skin } from './skin';
import { read_cast } from './stage';
import type { Cast } from '../engine/cast';
import type { Side } from '../engine/figure';
import jazz from '../scenes/biodigital-jazz/score.json';
import plane from '../scenes/control-plane/score.json';
import alone from '../scenes/zero-dependencies/score.json';

const FRAME = 1 / 15;
const LONG = 60_000;

const CHART: Readonly<Record<number, string>> = Object.freeze({
    48: '123456',
    49: '123456q',
    50: '12345',
    51: '1234',
    52: '1235',
    53: '123',
    54: '123p',
    55: '12',
    56: '14',
    57: '1',
    58: '2',
    59: '',
    60: '123456',
    61: '123456q',
    62: '12345',
    63: '1234',
    64: '1235',
    65: '123',
    66: '123p',
    67: '12',
    68: '14',
    69: '1',
    70: '2',
    71: '',
    72: '',
    73: '',
    74: '123',
    75: '12',
    76: '124',
    77: '134',
});

const KEYS: readonly Key[] = Object.freeze([
    { finger: 1, name: '1', shut: 2.32, side: 'Left' },
    { finger: 2, name: '2', shut: 2.32, side: 'Left' },
    { finger: 3, name: '3', shut: 2.32, side: 'Left' },
    { finger: 1, name: '4', shut: 2.32, side: 'Right' },
    { finger: 2, name: '5', shut: 2.32, side: 'Right' },
    { finger: 3, name: '6', shut: 2.32, side: 'Right' },
    { finger: 4, name: 'p', shut: 2.24, side: 'Left' },
    { finger: 4, name: 'q', shut: 2.24, side: 'Right' },
]);

const SECTION = Object.freeze([
    { cast: 1, voice: 'sax0' },
    { cast: 2, voice: 'sax1' },
    { cast: 3, voice: 'sax2' },
    { cast: 4, voice: 'sax3' },
]);

const CONCERTS = Object.freeze([
    { notes: alone, page: 'zero-dependencies', players: [{ cast: 0, voice: 'sax' }], step: 0 },
    { notes: alone, page: 'zero-dependencies', players: [{ cast: 0, voice: 'sax' }], step: 1 },
    { notes: alone, page: 'zero-dependencies', players: [{ cast: 0, voice: 'sax' }], step: 2 },
    { notes: jazz, page: 'biodigital-jazz', players: [{ cast: 4, voice: 'sax' }], step: 1 },
    { notes: plane, page: 'control-plane', players: SECTION, step: 0 },
    { notes: plane, page: 'control-plane', players: SECTION, step: 1 },
    { notes: plane, page: 'control-plane', players: SECTION, step: 2 },
]);

interface Key {
    readonly finger: number;
    readonly name: string;
    readonly shut: number;
    readonly side: Side;
}

mock.module('@/philosophy/engine/surface', () => ({ load_skin }));

const library = create_library();

afterAll(() => {
    mock.restore();
});

function read_shut(cast: Cast): string {
    assert(cast.layout.rigs !== undefined, 'the cast of the saxophonist has no rigs');

    const shut = KEYS.filter(({ finger, shut: near, side }) => (
        find_within(cast, read_tip(cast, '', side, finger), 'horn')[0] < near
    ));

    return shut.map(({ name }) => name).join('');
}

describe('Saxophonist', () => {
    test('presses the keys of the fingering chart for each note', async () => {
        const player = await Saxophonist.load(library);
        const pitches = Object.keys(CHART).map(Number);
        const line = write_line(pitches.map((pitch, index) => (
            { finger: 0, force: 0.7, from: index * 0.5, long: 0.48, pitch }
        )), pitches.length * 0.5);
        const played = pitches.map((_, index) => {
            const time = index * 0.5 + 0.1;
            player.play({ beat: 0, energy: 1, grown: 1, light: 1, time }, { line, time });

            return read_shut(player.cast);
        });

        expect(played).toEqual(Object.values(CHART));
    });
});

describe.each(CONCERTS)('the saxophone on step $step of $page', (concert) => {
    const { notes, page, players, step } = concert;

    test('the pressed keys match the notes that are heard', async () => {
        const voices = players.map(({ voice }) => voice);
        const show = { frame: FRAME, notes, page, step, voices };
        const wrong: string[] = [];
        const struck: string[] = [];

        const written = await attend(library, show, (picture, heard) => {
            for (const { name, voice } of list_struck(heard)) {
                const player = players.find((other) => other.voice === voice);
                assert(player !== undefined, 'the voice has no player');

                const shut = read_shut(read_cast(picture, player.cast));
                struck.push(voice);

                if (CHART[Number(name)] === shut) continue;

                wrong.push(`${voice} is heard with ${name} and fingers ${shut}`);
            }
        });

        expect(struck.length).toBeGreaterThanOrEqual(written);
        expect(new Set(struck).size).toBe(voices.length);
        expect(wrong).toEqual([]);
    }, LONG);
});
