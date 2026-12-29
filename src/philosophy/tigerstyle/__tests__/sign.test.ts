import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { at, dot, subtract, type Vector } from '@/philosophy/engine/vector';
import { read_spot } from '../scenes/make-the-roads-bigger/street';
import { create_library } from './fakes';
import address from '../scenes/make-the-roads-bigger/street.bin?url';
import layout from '../scenes/make-the-roads-bigger/street.json';

const ACROSS = subtract(read_spot(0, 1), read_spot(0, 0));
const APART = 4;
const ALONG = subtract(read_spot(1, 0), read_spot(0, 0));
const FIELDS = 16;
const LETTERS = 4;

interface Bar {
    readonly deep: number;
    readonly from: number;
    readonly high: number;
    readonly low: number;
    readonly to: number;
}

const library = create_library();
const cast = await library.load(layout, address);

afterAll(() => { mock.restore(); });

function list_bars(group: string): readonly Bar[] {
    assert(group.length > 0, 'the group name is empty');

    const bars = cast.read_strokes(group).map(({ lines }) => {
        const places = Array.from({ length: lines.length / FIELDS }, (_, index): Vector => [
            lines[index * FIELDS] ?? 0,
            lines[index * FIELDS + 1] ?? 0,
            lines[index * FIELDS + 2] ?? 0,
        ]);
        const [alongs, deeps, highs] = [
            places.map((place) => dot(place, ALONG)),
            places.map((place) => dot(place, ACROSS)),
            places.map((place) => place[1]),
        ];

        return {
            deep: deeps.reduce((sum, deep) => sum + deep, 0) / deeps.length,
            from: Math.min(...alongs),
            high: Math.max(...highs),
            low: Math.min(...highs),
            to: Math.max(...alongs),
        };
    });
    assert(bars.length > 0, 'the group has no strokes');

    return bars;
}

function list_letters(bars: readonly Bar[]): readonly Bar[] {
    assert(bars.length >= LETTERS, 'there are fewer than 4 strokes');

    const letters: Bar[] = [];

    for (const bar of bars.toSorted((one, other) => one.from - other.from)) {
        const last = letters.at(-1);
        const touches = last !== undefined && bar.from <= last.to + APART;

        if (touches) letters.splice(-1, 1, join(last, bar));
        else letters.push(bar);
    }

    return letters;
}

function join(one: Bar, other: Bar): Bar {
    assert(one.to >= one.from, 'the first stroke ends before its start');
    assert(other.to >= other.from, 'the second stroke ends before its start');

    return {
        deep: (one.deep + other.deep) / 2,
        from: Math.min(one.from, other.from),
        high: Math.max(one.high, other.high),
        low: Math.min(one.low, other.low),
        to: Math.max(one.to, other.to),
    };
}

describe('the sign above the wide road', () => {
    const frame = list_bars('frame');
    const letters = list_letters(list_bars('wide'));
    const posts = frame.filter(({ from, high, low, to }) => high - low > 30 && to - from < 1);
    const rails = frame.filter(({ from, high, low, to }) => high - low < 1 && to - from > 200);

    test('has 4 letters, 2 rails and more than 8 posts', () => {
        expect(letters).toHaveLength(LETTERS);
        expect(rails).toHaveLength(2);
        expect(posts.length).toBeGreaterThan(8);
    });

    test('the posts start at the ground and reach above both rails', () => {
        for (const { deep, high, low } of posts) {
            expect(Math.abs(low)).toBeLessThan(0.2);

            for (const rail of rails) {
                expect(high).toBeGreaterThan(rail.high);
                expect(Math.abs(deep - rail.deep)).toBeLessThan(0.5);
            }
        }
    });

    test('the letters cross both rails and do not touch the ground', () => {
        for (const { deep, from, high, low, to } of letters) {
            expect(low).toBeGreaterThan(5);

            for (const rail of rails) {
                expect(low).toBeLessThan(rail.low);
                expect(high).toBeGreaterThan(rail.high);
                expect(rail.from).toBeLessThan(from);
                expect(rail.to).toBeGreaterThan(to);
                expect(Math.abs(deep - rail.deep)).toBeLessThan(5);
                expect(rail.deep).toBeGreaterThan(deep);
            }
        }
    });

    test('the row of posts extends beyond the letters with gaps of less than 30 units', () => {
        const places = posts.map(({ from }) => from).toSorted((one, other) => one - other);
        const gaps = places.slice(1).map((place, index) => place - at(places, index));

        expect(at(places, 0)).toBeLessThan(at(letters, 0).from);
        expect(places.at(-1)).toBeGreaterThan(at(letters, LETTERS - 1).to);
        expect(Math.max(...gaps)).toBeLessThan(30);
    });

    test('the frame is drawn after the city and before the letters', () => {
        const order = ['city', 'frame', 'wide'].map((group) => layout.groups.indexOf(group));

        expect(order).toEqual(order.toSorted((one, other) => one - other));
        expect(order[0]).toBeGreaterThan(-1);
    });
});
