import { describe, expect, test } from 'bun:test';
import { at } from '@/explainers/engine/vector';
import { BEAT_SECONDS, World } from '@/explainers/engine/world';
import { render_sound } from '@/explainers/sound/bank';
import { describe_sound } from '@/explainers/sound/catalog';
import { SAMPLE_RATE } from '@/explainers/sound/samples';
import { arrange } from '@/explainers/sound/score';
import { find_note, find_tune, NOTES } from '@/explainers/sound/tuning';
import { assert } from '@/utils/assert';
import { PAGES } from '../content';
import { find_place } from '../place';
import { find_source } from '../scenes';
import { listen_to, type Sound } from './heard';
import type { CueKind } from '@/explainers/engine/cues';
import type { SoundName } from '@/explainers/sound/catalog';

const APART_SECONDS = 0.15;
const LOUD = 0.75;
const PURE_MAX = 8;
const TOGETHER_SECONDS = 0.03;

const LANDINGS: readonly CueKind[] = Object.freeze(['bowl', 'deck', 'stone']);

const SHARED = Object.freeze(['dynamic-memory', 'scope', 'warnings'].map((slug) => {
    return [slug, find_place(slug).page] as const;
}));

interface Ring {
    readonly end: number;
    readonly name: SoundName;
    readonly start: number;
}

interface Struck {
    readonly pitch: number;
    readonly time: number;
}

function count_stones(page: number): number {
    assert(page < PAGES.length, 'there are fewer pages');

    const world = new World();
    const { scene: SceneFor } = find_source(page);
    new SceneFor(world).prepare();
    assert(world.stones.total > 0, 'the page has no path');

    return world.stones.total;
}

function find_length(name: SoundName): number {
    assert(name.length > 0, 'a sound has a name');

    const lengths = Array.from({ length: describe_sound(name).total }, (_, index) => {
        return render_sound({ index, name }).length;
    });

    const longest = Math.max(...lengths) / SAMPLE_RATE;
    assert(longest > 0, 'nothing sounds like that');

    return longest;
}

function find_pairs<Item extends { readonly time: number }>(
    items: readonly Item[],
    gap_max: number,
): readonly (readonly [Item, Item])[] {
    assert(gap_max > 0, 'whatever is close is still apart');
    assert(items.length > 1, 'it takes two to be close');

    return items.flatMap((item, index) => {
        return items
            .slice(index + 1)
            .filter(({ time }) => time - item.time < gap_max)
            .map((other) => [item, other] as const);
    });
}

function is_pure(ratio: number): boolean {
    assert(ratio > 0, 'a pitch is above nothing');

    return Array.from({ length: PURE_MAX }, (_, index) => ratio * (index + 1)).some((part) => {
        return part < PURE_MAX + 0.5 ? Math.abs(part - Math.round(part)) < 1e-9 : false;
    });
}

function read_rings(sounds: readonly Sound[], total: number, tune: number): readonly Ring[] {
    assert(sounds.length > 0, 'nothing was heard');
    assert(total > 0, 'the page has no path');
    assert(tune >= 0, 'the tunes are counted from zero');

    const parts = sounds.flatMap((sound) => {
        const voices = arrange({ ...sound, late: 0, worn: 0 }, { total, tune });

        return voices.map((voice) => ({ ...voice, time: sound.time }));
    });

    const names = [...new Set(parts.map(({ name }) => name))];
    const lengths = new Map(names.map((name) => [name, find_length(name)] as const));

    return parts.map(({ name, rate = 1, time }) => {
        return { end: time + (lengths.get(name) ?? 0) / rate, name, start: time };
    });
}

describe.each(SHARED)('the balls that cross %s one after another', (_, page) => {
    const total = count_stones(page);
    const tune = find_tune(page, PAGES.length);

    const landings = listen_to(find_source(page)).sounds
        .filter(({ force, kind }) => (LANDINGS.includes(kind) ? force > LOUD : false))
        .sort((first, second) => first.time - second.time);

    const struck: readonly Struck[] = landings.flatMap(({ stone, time }) => {
        return stone === null ? [] : [{ pitch: at(NOTES, find_note(stone, total, tune)), time }];
    });

    test('land together or clearly one after the other, and never stumble', () => {
        const gaps = find_pairs(landings, APART_SECONDS).map(([first, second]) => {
            return second.time - first.time;
        });

        expect(landings.length).toBeGreaterThan(40);
        expect(Math.max(0, ...gaps)).toBeLessThan(TOGETHER_SECONDS);
    });

    test('land in between each other', () => {
        const turns = find_pairs(landings, 0.75 * BEAT_SECONDS).filter(([first, second]) => {
            return second.time - first.time > APART_SECONDS;
        });

        expect(turns.length).toBeGreaterThan(8);
    });

    test('play notes that fit when they land together', () => {
        for (const [first, second] of find_pairs(struck, APART_SECONDS)) {
            expect(first.pitch).not.toBe(second.pitch);
            expect(is_pure(first.pitch / second.pitch)).toBe(true);
        }
    });

    test('do not repeat the note that was just played', () => {
        const near = find_pairs(struck, 0.75 * BEAT_SECONDS);

        expect(near.filter(([first, second]) => first.pitch === second.pitch)).toEqual([]);
    });

    test('are all heard, however many ring at the same time', () => {
        const rings = read_rings(landings, total, tune);

        for (const { name, start } of rings) {
            const ringing = rings.filter((ring) => {
                return ring.name === name ? ring.start <= start && ring.end > start : false;
            });

            expect(ringing.length).toBeLessThanOrEqual(describe_sound(name).most);
        }
    });
});
