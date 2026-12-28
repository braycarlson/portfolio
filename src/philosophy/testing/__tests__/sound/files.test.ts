import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../../content';
import { find_family, type ClipEntry, type ClipSource } from '../../sound/clips';
import { LIBRARY } from '../../sound/library';
import { find_place, PLACES, type PlaceName, type TouchName } from '../../sound/score';
import { PACKS, REELS } from './files';
import { find_scene, listen } from './listen';

const BEDS: readonly string[] = Object.freeze(['air', 'room']);
const LOOP_LEAST = 1.5;
const RATE = 24;
const REEL_MOST = 6;
const SIZE_FIRST = 2_200_000;
const SIZE_MOST = 1_200_000;
const TAIL = 0.2;
const TOUCHES: readonly TouchName[] = Object.freeze(['blow', 'part', 'shut', 'strike', 'tap']);

interface Heard {
    readonly flows: Set<string>;
    readonly strikes: Set<string>;
}

const HEARD: ReadonlyMap<PlaceName, Heard> = listen_everywhere();

function list_clips(pack: string, index: number): readonly ClipEntry[] {
    assert(pack in PACKS, 'there is no such pack');
    assert(index >= 0, 'the reels are counted from zero');

    const clips = Object.values(PACKS[pack]?.table ?? {}).filter(({ reel }) => reel === index);
    assert(clips.length > 0, 'the reel is empty');

    return clips;
}

function list_families({ table }: ClipSource): ReadonlySet<string> {
    assert(Object.keys(table).length > 0, 'the recording has no clips');

    const families = new Set(Object.keys(table).map(find_family));
    assert(families.size <= Object.keys(table).length, 'a clip has two families');

    return families;
}

function listen_everywhere(): ReadonlyMap<PlaceName, Heard> {
    assert(PAGES.length > 0, 'there is no page');

    const heard = new Map<PlaceName, Heard>();

    for (const { id, steps } of PAGES) {
        const place = find_place(id);
        const { flows, strikes } = heard.get(place) ?? { flows: new Set(), strikes: new Set() };
        heard.set(place, { flows, strikes });

        for (const [step] of steps.entries()) {
            const listened = listen(id, step, RATE);

            for (const { name } of listened.strikes) strikes.add(name);

            for (const [name, levels] of listened.flows) {
                if (Math.max(...levels) > 0) flows.add(name);
            }
        }
    }

    assert(heard.size === Object.keys(LIBRARY.places).length, 'nobody ever visits some place');

    return heard;
}

describe('the recordings', () => {
    test('every reel is as long as its table says', () => {
        for (const { index, long, pack } of REELS) {
            const clips = list_clips(pack, index);
            const ends = Math.max(...clips.map((clip) => clip.from + clip.long));
            expect(long).toBeGreaterThan(ends);
            expect(long).toBeLessThan(ends + TAIL);
        }
    });

    test('every file is over with its last reel', () => {
        for (const { address, ends, table } of Object.values(PACKS)) {
            const last = Math.max(...Object.values(table).map(({ reel }) => reel));
            expect(ends).toHaveLength(last + 1);
            expect(at(ends, last)).toBe(Bun.file(address).size);
        }
    });

    test('a reel is short or holds a single clip, so decoding it never stops the picture', () => {
        for (const { index, long, pack } of REELS) {
            const alone = list_clips(pack, index).length === 1;
            expect({ index, pack, short: long <= REEL_MOST || alone }).toEqual({
                index,
                pack,
                short: true,
            });
        }
    });

    test('no visitor waits for files that are too large', () => {
        const effects = Bun.file(LIBRARY.effects.address).size;

        for (const { address } of Object.values(LIBRARY.places)) {
            expect(Bun.file(address).size).toBeLessThan(SIZE_MOST);
            expect(Bun.file(address).size + effects).toBeLessThan(SIZE_FIRST);
        }
    });

    test('no two clips share the same seconds', () => {
        for (const { index: reel, pack } of REELS) {
            const clips = list_clips(pack, reel).toSorted((one, other) => one.from - other.from);

            for (const [index, { from }] of clips.slice(1).entries()) {
                const before = at(clips, index);
                expect(before.from + before.long).toBeLessThanOrEqual(from);
            }
        }
    });
});

describe('what is recorded', () => {
    test('every page sounds like the place it shows, and the camp like itself', () => {
        expect(Object.keys(PLACES).toSorted()).toEqual(PAGES.map(({ id }) => id).toSorted());

        for (const { id } of PAGES) {
            const place = id === 'evening' ? 'camp' : find_scene(id).area;
            expect({ id, place: find_place(id) }).toEqual({ id, place });
        }
    });

    test('everything that can be heard in a place was recorded', () => {
        const effects = list_families(LIBRARY.effects);

        for (const [place, { flows, strikes }] of HEARD) {
            const near = list_families(LIBRARY.places[place]);
            const known = new Set([...effects, ...near]);
            const lost = [...flows, ...strikes].filter((name) => !known.has(name));
            expect({ lost, place }).toEqual({ lost: [], place });
        }

        for (const touch of TOUCHES) expect(effects.has(touch)).toBe(true);
    });

    test('nothing was recorded that nobody can hear', () => {
        const borrowed = new Set<string>(TOUCHES);

        for (const [place, { flows, strikes }] of HEARD) {
            const near = list_families(LIBRARY.places[place]);
            const heard = new Set<string>([...BEDS, ...flows, ...strikes]);
            const idle = [...near].filter((name) => !heard.has(name));
            expect({ idle, place }).toEqual({ idle: [], place });

            for (const name of heard) if (!near.has(name)) borrowed.add(name);
        }

        const idle = [...list_families(LIBRARY.effects)].filter((name) => !borrowed.has(name));
        expect(idle).toEqual([]);
    });

    test('a loop is one long clip, and every place has one air and one room', () => {
        for (const [place, { flows }] of HEARD) {
            for (const name of ['air', ...flows]) {
                const near = LIBRARY.places[place].table;
                const { long = 0 } = near[name] ?? LIBRARY.effects.table[name] ?? {};
                expect({ lasts: long > LOOP_LEAST, name }).toEqual({ lasts: true, name });
                expect(near[`${name}-1`]).toBeUndefined();
            }

            expect(LIBRARY.places[place].table).toHaveProperty('room');
        }
    });
});
