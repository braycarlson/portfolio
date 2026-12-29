import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at, distance, type Pair } from '@/philosophy/engine/vector';
import {
    COLORS,
    FILLS,
    LINES,
    read_pen,
    read_share,
    type Line,
} from '../scenes/primary-colors/sketch';
import { find_jump, FRAME } from './chance';

const HOME: Pair = Object.freeze([2.9, -0.6] as const);

function measure({ points }: Line): number {
    assert(points.length > 1, 'the line has fewer than 2 points');

    const long = points.slice(1).reduce((sum, point, index) => (
        sum + distance(at(points, index), point)
    ), 0);
    assert(long > 0, 'the length of the line is not positive');

    return long;
}

function read_last(lines: readonly Line[]): number {
    assert(lines.length > 0, 'the list of lines is empty');

    return at(lines, lines.length - 1).until;
}

describe.each([['outlines', LINES], ['colors', FILLS]] as const)('the %s', (_, lines) => {
    test('are drawn one after the other', () => {
        for (const [index, { from, until }] of lines.entries()) {
            expect(until).toBeGreaterThan(from);

            if (index > 0) expect(from).toBeGreaterThan(at(lines, index - 1).until);
        }
    });

    test('are drawn from the first to the last point with the pen on the paper', () => {
        for (const line of lines) {
            const [first, last] = [at(line.points, 0), at(line.points, line.points.length - 1)];
            const [start, end] = [line.from, line.until - 1e-6].map((clock) => (
                read_pen(lines, clock, HOME)
            ));

            expect(read_share(line, line.from)).toBe(0);
            expect(read_share(line, line.until)).toBe(1);
            expect(start?.lifted).toBe(0);
            expect(end?.lifted).toBe(0);
            expect(start?.place).toEqual([first[0], first[1]]);
            expect(end?.place[0]).toBeCloseTo(last[0], 4);
            expect(end?.place[1]).toBeCloseTo(last[1], 4);
        }
    });

    test('the pen is lifted between two lines', () => {
        for (let index = 1; index < lines.length; index += 1) {
            const middle = (at(lines, index - 1).until + at(lines, index).from) / 2;

            expect(read_pen(lines, middle, HOME).lifted).toBeGreaterThan(0.2);
        }
    });

    test('the pen moves without jumps', () => {
        const jump = find_jump(read_last(lines) + 2, (clock) => {
            const { lifted, place } = read_pen(lines, clock, HOME);

            return [lifted, ...place];
        });

        expect(jump / FRAME).toBeLessThan(24);
    });
});

test('the outlines are drawn at the same speed', () => {
    const paces = LINES.map((line) => measure(line) / (line.until - line.from));

    expect(Math.max(...paces) - Math.min(...paces)).toBeLessThan(1e-9);
});

test('the number of fills equals the number of colors', () => {
    expect(FILLS).toHaveLength(COLORS);
});
