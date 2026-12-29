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
    assert(pack in PACKS, 'the pack does not exist');
    assert(index >= 0, 'the reel index is negative');

    const clips = Object.values(PACKS[pack]?.table ?? {}).filter(({ reel }) => reel === index);
    assert(clips.length > 0, 'the reel has no clips');

    return clips;
}

function list_families({ table }: ClipSource): ReadonlySet<string> {
    assert(Object.keys(table).length > 0, 'the recording has no clips');

    const families = new Set(Object.keys(table).map(find_family));
    assert(families.size <= Object.keys(table).length, 'there are more families than clips');

    return families;
}

function listen_everywhere(): ReadonlyMap<PlaceName, Heard> {
    assert(PAGES.length > 0, 'the list of pages is empty');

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

    assert(heard.size === Object.keys(LIBRARY.places).length, 'a place has no page');

    return heard;
}

describe('the recordings', () => {
    test('the duration of each reel matches its table', () => {
        for (const { index, long, pack } of REELS) {
            const clips = list_clips(pack, index);
            const ends = Math.max(...clips.map((clip) => clip.from + clip.long));
            expect(long).toBeGreaterThan(ends);
            expect(long).toBeLessThan(ends + TAIL);
        }
    });

    test('each file ends with its last reel', () => {
        for (const { address, ends, table } of Object.values(PACKS)) {
            const last = Math.max(...Object.values(table).map(({ reel }) => reel));
            expect(ends).toHaveLength(last + 1);
            expect(at(ends, last)).toBe(Bun.file(address).size);
        }
    });

    test('a reel with more than one clip is at most 6 seconds long', () => {
        for (const { index, long, pack } of REELS) {
            const alone = list_clips(pack, index).length === 1;
            expect({ index, pack, short: long <= REEL_MOST || alone }).toEqual({
                index,
                pack,
                short: true,
            });
        }
    });

    test('the files of each place are below the size limits', () => {
        const effects = Bun.file(LIBRARY.effects.address).size;

        for (const { address } of Object.values(LIBRARY.places)) {
            expect(Bun.file(address).size).toBeLessThan(SIZE_MOST);
            expect(Bun.file(address).size + effects).toBeLessThan(SIZE_FIRST);
        }
    });

    test('the clips of a reel do not overlap', () => {
        for (const { index: reel, pack } of REELS) {
            const clips = list_clips(pack, reel).toSorted((one, other) => one.from - other.from);

            for (const [index, { from }] of clips.slice(1).entries()) {
                const before = at(clips, index);
                expect(before.from + before.long).toBeLessThanOrEqual(from);
            }
        }
    });
});

describe('the library', () => {
    test('find_place returns the area of the scene, or camp for evening', () => {
        expect(Object.keys(PLACES).toSorted()).toEqual(PAGES.map(({ id }) => id).toSorted());

        for (const { id } of PAGES) {
            const place = id === 'evening' ? 'camp' : find_scene(id).area;
            expect({ id, place: find_place(id) }).toEqual({ id, place });
        }
    });

    test('contains a clip for each sound that a place can play', () => {
        const effects = list_families(LIBRARY.effects);

        for (const [place, { flows, strikes }] of HEARD) {
            const near = list_families(LIBRARY.places[place]);
            const known = new Set([...effects, ...near]);
            const lost = [...flows, ...strikes].filter((name) => !known.has(name));
            expect({ lost, place }).toEqual({ lost: [], place });
        }

        for (const touch of TOUCHES) expect(effects.has(touch)).toBe(true);
    });

    test('contains no unused clips', () => {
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

    test('each loop is one clip longer than 1.5 seconds and each place has a room clip', () => {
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
