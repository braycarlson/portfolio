import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { at, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';
import { load_scene } from '../scenes';
import { BOWS_LONG } from '../scenes/biodigital-jazz/company';
import { BOWS_FROM } from '../scenes/biodigital-jazz/scene';
import { load_program } from '../scenes/programs';
import { create_library } from './fakes';
import { load_skin, type Skin } from './skin';
import { find_sunk, pick_solid, read_places, type Solid } from './solid';
import { play_run } from './stage';
import type { CastLayout } from '../engine/cast';
import type { Picture } from '../engine/scene';
import bassist_address from '../band/bassist.bin?url';
import bassist_layout from '../band/bassist.json';
import drummer_address from '../band/drummer.bin?url';
import drummer_layout from '../band/drummer.json';
import pianist_address from '../band/pianist.bin?url';
import pianist_layout from '../band/pianist.json';
import saxophonist_address from '../band/saxophonist.bin?url';
import saxophonist_layout from '../band/saxophonist.json';
import trumpeter_address from '../band/trumpeter.bin?url';
import trumpeter_layout from '../band/trumpeter.json';
import leader_address from '../scenes/control-plane/cast.bin?url';
import leader_layout from '../scenes/control-plane/cast.json';
import stagehand_address from '../scenes/nouns-and-verbs/cast.bin?url';
import stagehand_layout from '../scenes/nouns-and-verbs/cast.json';
import singer_address from '../scenes/simplicity-and-elegance/cast.bin?url';
import singer_layout from '../scenes/simplicity-and-elegance/cast.json';
import pair_address from '../scenes/zero-copy/pair.bin?url';
import pair_layout from '../scenes/zero-copy/pair.json';

const ASIDE = 0.3;
const FORWARD = 2;
const FRAME = 0.1;
const FRAMES_BETWEEN = 3;
const LONG = 60_000;
const ROUNDS = 6;

type Loaded = readonly [
    name: string,
    layout: CastLayout,
    address: string,
    prefix: string,
];

const ROW: readonly Loaded[] = Object.freeze([
    ['pianist', pianist_layout, pianist_address, ''],
    ['woman', pair_layout, pair_address, 'b_'],
    ['man', pair_layout, pair_address, 'a_'],
    ['trumpeter', trumpeter_layout, trumpeter_address, ''],
    ['singer', singer_layout, singer_address, ''],
    ['leader', leader_layout, leader_address, ''],
    ['drummer', drummer_layout, drummer_address, ''],
    ['saxophonist', saxophonist_layout, saxophonist_address, ''],
    ['stagehand', stagehand_layout, stagehand_address, ''],
    ['bassist', bassist_layout, bassist_address, ''],
]);

interface Cut {
    readonly body: Solid['corners'];
    readonly head: Solid['corners'];
}

interface Person {
    readonly body: Solid;
    readonly crown: Vector;
    readonly head: Solid;
}

interface Moment {
    readonly people: readonly Person[];
    readonly time: number;
}

const library = create_library();
const skins = await Promise.all(ROW.map(([, layout, address]) => load_skin(layout, address)));
const CUTS = Object.freeze(ROW.map((loaded, index) => cut_skin(loaded, at(skins, index))));

afterAll(() => { mock.restore(); });

const MOMENTS = Object.freeze(await list_moments());

function cut_skin([, layout, , prefix]: Loaded, skin: Skin): Cut {
    assert(layout.bones.length > 0, 'the list of bones is empty');
    assert(prefix.length < 3, 'the prefix is longer than 2 characters');
    assert(skin.count > 0, 'the skin has no points');

    const rig = layout.rigs?.find((other) => other.prefix === prefix);
    assert(rig !== undefined, 'the layout has no rig with this prefix');
    const own = new Set(rig.names.map((name) => prefix + name));
    const flat = Array.from({ length: skin.count }, () => VECTOR_ZERO);

    return {
        body: pick_solid(skin, flat, (lead) => own.has(lead)).corners,
        head: pick_solid(skin, flat, (lead) => lead === `${prefix}Head`).corners,
    };
}

async function list_moments(): Promise<readonly Moment[]> {
    assert(skins.length === ROW.length, 'the numbers of skins and people differ');

    const moments: Moment[] = [];
    const scene = await load_scene('biodigital-jazz', library);
    const run = { frame: FRAME, seconds: BOWS_FROM + BOWS_LONG, started: 0, step: 2 };

    play_run(scene, run, (picture, since) => {
        if (since < BOWS_FROM) return;
        if (Math.round(since / FRAME) % FRAMES_BETWEEN !== 0) return;

        moments.push({
            people: ROW.map((_, index) => read_person(picture, index)),
            time: since - BOWS_FROM,
        });
    });
    assert(moments.length > 20, 'fewer than 21 moments were recorded');

    return moments;
}

function read_person({ casts }: Picture, index: number): Person {
    assert(casts.length >= ROW.length - 1, 'the picture has too few casts');
    assert(index < ROW.length, 'the index in the row is out of range');

    const [, layout] = at(ROW, index);
    const cast = casts.find((other) => other.layout.bones === layout.bones);
    assert(cast !== undefined, 'the cast of the person is missing');
    const { body, head } = at(CUTS, index);
    const places = read_places(cast, at(skins, index));
    const crown = [...new Set(head)].map((corner) => at(places, corner));

    return {
        body: { corners: body, places },
        crown: [0, 1, 2].map((axis) => (
            crown.reduce((sum, place) => sum + at(place, axis), 0) / crown.length
        )) as [number, number, number],
        head: { corners: head, places },
    };
}

function read_name(index: number): string {
    assert(index >= 0, 'the index in the row is negative');

    return at(ROW, index)[0];
}

async function list_claps(): Promise<readonly (readonly [from: number, to: number])[]> {
    const { sheet, source: { table } } = await load_program('biodigital-jazz');
    const cues = at(sheet, 2).filter(({ name }) => name.startsWith('applause'));
    assert(cues.length > 0, 'the step has no applause cues');

    const claps = cues.flatMap(({ clips, every, from }) => (
        Array.from({ length: every > 0 ? ROUNDS : 1 }, (_, round) => {
            const clip = table[at(clips, round % clips.length)];
            assert(clip !== undefined, 'the clip of the applause is missing');

            return [from + round * every, from + round * every + clip.long] as const;
        })
    ));
    assert(claps.length >= cues.length, 'there are fewer claps than cues');

    return claps;
}

describe('the bow on the closing page', () => {
    test('no head intersects the body of a neighbor', () => {
        for (const { people, time } of MOMENTS) {
            for (const [index, { head }] of people.entries()) {
                for (const other of [index - 1, index + 1]) {
                    const neighbor = people[other];

                    if (neighbor === undefined) continue;

                    const who = [time, read_name(index), read_name(other)];
                    expect([...who, find_sunk(head, neighbor.body) < 0]).toEqual([...who, true]);
                }
            }
        }
    }, LONG);

    test('an applause clip covers each bow from its start to its end', async () => {
        const claps = await list_claps();
        const [first] = MOMENTS;
        assert(first !== undefined, 'the first moment is missing');

        const bowed = MOMENTS.filter(({ people }) => people.some(({ crown }, index) => (
            crown[1] < at(first.people, index).crown[1] - FORWARD
        )));
        const [start, end] = [bowed[0], bowed.at(-1)];
        assert(start !== undefined, 'the first moment of the bow is missing');
        assert(end !== undefined, 'the last moment of the bow is missing');

        expect(end.time - start.time).toBeGreaterThan(1);

        for (let round = 0; round < ROUNDS; round += 1) {
            const since = BOWS_FROM + round * BOWS_LONG;
            const clapped = claps.some(([from, to]) => (
                from <= since + start.time && to >= since + end.time
            ));

            expect([round, clapped]).toEqual([round, true]);
        }
    });

    test('each head moves forward and not to the side', () => {
        const [first, ...rest] = MOMENTS;
        assert(first !== undefined, 'the first moment is missing');

        for (const [index, { crown: from }] of first.people.entries()) {
            const places = rest.map(({ people }) => at(people, index).crown);
            const deepest = places.reduce((least, place) => place[1] < least[1] ? place : least);
            const forward = deepest[2] - from[2];
            const aside = Math.abs(deepest[0] - from[0]) / forward;

            expect([read_name(index), forward > FORWARD]).toEqual([read_name(index), true]);
            expect([read_name(index), aside < ASIDE]).toEqual([read_name(index), true]);
        }
    });
});
