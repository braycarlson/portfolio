import { afterAll, describe, expect, mock, test } from 'bun:test';
import { at, is_vector, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { create_view } from '../engine/view';
import { load_scene } from '../scenes';
import { create_library } from './fakes';
import { load_skin } from './skin';
import { read_places } from './solid';
import { play_run, read_cast, skip } from './stage';
import type { CastLayout } from '../engine/cast';
import type { Picture } from '../engine/scene';
import bassist_address from '../band/bassist.bin?url';
import bassist_layout from '../band/bassist.json';
import drummer_address from '../band/drummer.bin?url';
import drummer_layout from '../band/drummer.json';
import pianist_address from '../band/pianist.bin?url';
import pianist_layout from '../band/pianist.json';
import trumpeter_address from '../band/trumpeter.bin?url';
import trumpeter_layout from '../band/trumpeter.json';
import words_address from '../scenes/primary-colors/cast.bin?url';
import words_layout from '../scenes/primary-colors/cast.json';

const FIELDS = 16;
const LONG = 60_000;
const TALL = 900;
const WIDE = 1600;

type Loaded = readonly [layout: CastLayout, address: string];

const PLAYERS: readonly Loaded[] = Object.freeze([
    [pianist_layout, pianist_address],
    [bassist_layout, bassist_address],
    [trumpeter_layout, trumpeter_address],
    [drummer_layout, drummer_address],
]);

interface Room {
    readonly high: number;
    readonly low: number;
}

const library = create_library();
const skins = await Promise.all(PLAYERS.map(([layout, address]) => load_skin(layout, address)));
const words = await library.load(words_layout, words_address);

afterAll(() => { mock.restore(); });

function list_gaps(rooms: readonly Room[]): readonly number[] {
    assert(rooms.length > 1, 'a gap lies between two things');

    return rooms.slice(1).map(({ low }, index) => low - at(rooms, index).high);
}

function list_ink(group: string): readonly Vector[] {
    assert(group.length > 0, 'a word has a name');

    const places = words.read_strokes(group).flatMap(({ lines }) => (
        Array.from({ length: lines.length / FIELDS }, (_, index): Vector => [
            lines[index * FIELDS] ?? 0,
            lines[index * FIELDS + 1] ?? 0,
            lines[index * FIELDS + 2] ?? 0,
        ])
    ));
    assert(places.length > 0, 'a word is written');

    return places;
}

function read_ink(group: string): Room {
    assert(group.length > 0, 'a word has a name');

    const across = list_ink(group).map(([x]) => x);

    return { high: Math.max(...across), low: Math.min(...across) };
}

function read_middle({ high, low }: Room): number {
    assert(high > low, 'a thing has a width');

    return (low + high) / 2;
}

function read_seen(places: readonly Vector[], { shot }: Picture): Room {
    assert(places.length > 0, 'nothing is seen');
    assert(shot.angle > 0, 'nobody is looking');

    const { matrix } = create_view(shot, WIDE / TALL);
    const [across, away] = [0, 3].map((row) => [0, 4, 8, 12].map((column) => (
        at(matrix, row + column)
    )));
    assert(across !== undefined, 'a view has a first row');
    assert(away !== undefined, 'a view has a last row');

    let [low, high] = [WIDE, 0];

    for (const place of places) {
        const spot = (1 + project(across, place) / project(away, place)) * WIDE / 2;
        [low, high] = [Math.min(low, spot), Math.max(high, spot)];
    }

    return { high, low };
}

function project(row: readonly number[], [x, y, z]: Vector): number {
    assert(row.length === 4, 'a view has four columns');
    assert(is_vector([x, y, z]), 'a place is somewhere');

    const value = at(row, 0) * x + at(row, 1) * y + at(row, 2) * z + at(row, 3);
    assert(Number.isFinite(value), 'a place is seen somewhere');

    return value;
}

describe('the four words over the band', () => {
    test.each(['word', 'wait'])('every %s has as much room as the next', (kind) => {
        const gaps = list_gaps([0, 1, 2, 3].map((index) => read_ink(`${kind}_${index}`)));

        expect(Math.min(...gaps)).toBeGreaterThan(3);
        expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(0.3);
    });

    test('fill the stage evenly to the left and to the right', () => {
        const [first, last] = [read_ink('word_0'), read_ink('word_3')];

        expect(Math.abs(first.low + last.high)).toBeLessThan(1.5);
    });
});

describe('the four players under the words', () => {
    test('stand apart by nearly the same room, each under its own word', async () => {
        const scene = await load_scene('primary-colors', library);
        const seen: { readonly players: readonly Room[]; readonly written: readonly Room[] }[] = [];
        const started = play_run(scene, { frame: 0.1, seconds: 9, started: 0, step: 0 }, skip);

        play_run(scene, { frame: 0.1, seconds: 12, started, step: 1 }, (picture, since) => {
            if (since < 11) return;

            seen.push({
                players: skins.map((skin, index) => (
                    read_seen(read_places(read_cast(picture, index + 1), skin), picture)
                )),
                written: skins.map((_, index) => read_seen(list_ink(`word_${index}`), picture)),
            });
        });

        expect(seen.length).toBeGreaterThan(5);

        for (const { players, written } of seen) {
            const gaps = list_gaps(players);

            expect(Math.min(...gaps)).toBeGreaterThan(50);
            expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(45);

            for (const [index, player] of players.entries()) {
                const word = at(written, index);

                expect(Math.abs(read_middle(player) - read_middle(word))).toBeLessThan(60);
            }
        }
    }, LONG);
});
