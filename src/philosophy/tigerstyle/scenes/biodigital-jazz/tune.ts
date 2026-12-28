import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { add, at, distance, scale, subtract, type Vector } from '@/philosophy/engine/vector';
import { survey, walk, type Road } from '../../engine/path';
import { SAXOPHONE, TRUMPET } from './parts';
import type { Line } from '../../band/score';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';

const FACING: Vector = Object.freeze([0, 0.1, 1] as const);
const FLOWS = 13;
const LOOSE = 11;
const NEAR = 2.1;
const NOTE_LONG = 1.5;
const POINTS = 240;
const REACH = 6;
const STRANDS = 3;

const CREAM = 0;
const GOLD = 7;
const PINK = 4;

interface Bead {
    readonly apart: number;
    readonly fat: number;
    readonly place: Vector;
}

interface Voice {
    readonly from: Vector;
    readonly line: Line;
    readonly road: Road;
    readonly tone: number;
    readonly trim: number;
}

const LOW: Voice = create_voice(PINK, GOLD, SAXOPHONE, [
    [22.4, 8.6, 6.4],
    [25.4, 14.5, 1.5],
    [28.4, 21.5, -5.6],
    [24.4, 26.2, -9.5],
    [20.4, 25.4, -12.4],
    [15.6, 23.2, -6.2],
    [10.6, 25.2, -12.4],
    [5.4, 21.6, -6.2],
    [0.2, 22.6, -12.4],
    [-4.2, 20.0, -6.2],
    [-10.5, 22.2, -9.5],
    [-19, 27.6, -14],
    [-30, 30, -20],
]);

const HIGH: Voice = create_voice(GOLD, CREAM, TRUMPET, [
    [27.6, 14.6, 4.6],
    [30.8, 18.6, -2],
    [31.8, 25.4, -7.4],
    [28.2, 28.8, -12.4],
    [22.4, 28.4, -6.2],
    [16.8, 28.8, -12.4],
    [12.6, 21.4, -6.2],
    [6.8, 20.0, -12.4],
    [2.0, 25.2, -6.2],
    [-3.0, 25.6, -12.4],
    [-9.6, 26.4, -12.4],
    [-20, 24.8, -14],
    [-31, 27, -20],
]);

const VOICES = Object.freeze([LOW, HIGH] as const);

export interface Heard {
    readonly loud: number;
    readonly place: Vector;
    readonly tone: number;
}

export interface Sounding {
    readonly from: Vector;
    readonly grown: number;
    readonly loud: number;
}

function create_voice(
    tone: number,
    trim: number,
    line: Line,
    points: readonly Vector[],
): Voice {
    assert(tone >= 0, 'the tones are counted from zero');
    assert(trim >= 0, 'the tones are counted from zero');
    assert(line.items.length > 1, 'a tune has more than one note');
    assert(points.length > 2, 'a tune goes somewhere');

    return Object.freeze({
        from: at(points, 0),
        line,
        road: survey(points, 220),
        tone,
        trim,
    });
}

export class Tune {
    public readonly ink: Ink;
    private heard: readonly Heard[] = [];

    constructor(library: Library) {
        assert(library !== null, 'a tune is drawn with live ink');

        this.ink = library.ink('tune', {
            points: POINTS,
            strokes: VOICES.length * STRANDS,
        }, ['tune']);
    }

    public flow(time: number, light: number, soundings: readonly Sounding[]): void {
        assert(time >= 0, 'the music starts at zero');
        assert(light >= 0, 'nothing is darker than dark');
        assert(soundings.length === VOICES.length, 'every horn is heard');

        this.ink.clear();
        this.ink.level('tune', { light });

        this.heard = VOICES.flatMap((voice, index) => {
            const sounding = at(soundings, index);
            const spots = read_notes(voice, time);

            if (sounding.grown > 0.01) this.paint(voice, sounding, spots, time);

            return spots
                .filter((spot) => spot < voice.road.long * sounding.grown)
                .map((spot): Heard => ({
                    loud: sounding.loud * smooth(3, 9, spot),
                    place: walk(voice.road, spot),
                    tone: voice.tone,
                }));
        });
    }

    public read_near(place: Vector): Heard | null {
        assert(place.length === 3, 'a lamp is somewhere');

        let best: Heard | null = null;

        for (const heard of this.heard) {
            const far = distance(heard.place, place);
            const loud = heard.loud * Math.exp(-((Math.max(0, far - 1.6) / NEAR) ** 2));

            if (loud > (best?.loud ?? 0.02)) best = { ...heard, loud };
        }

        return best;
    }

    private paint(
        voice: Voice,
        sounding: Sounding,
        spots: readonly number[],
        time: number,
    ): void {
        assert(voice.road.long > 0, 'a tune goes somewhere');
        assert(sounding.grown > 0, 'a silent horn paints nothing');
        assert(spots.every(Number.isFinite), 'a note is somewhere');
        assert(time >= 0, 'the music starts at zero');

        const { tone, trim } = voice;
        const beads = string_beads(voice, sounding, spots, time);

        function find_bead(share: number): Bead {
            assert(share >= 0, 'a tune starts at the horn');

            return at(beads, Math.round(share * (POINTS - 1)));
        }

        function read_fat(share: number): number {
            assert(share >= 0, 'a tune starts at the horn');

            const { fat } = find_bead(share);
            assert(fat > 0, 'a line is never thinner than nothing');

            return fat;
        }

        for (let strand = 0; strand < STRANDS; strand += 1) {
            const side = strand - 1;
            const main = strand === 1;

            this.ink.lay({
                facing: FACING,
                group: 0,
                seed: 0.21 + strand * 0.3,
                tone: main ? tone : trim,
                width: main ? 1 : 0.13,
            }, (share) => {
                const { apart, place: [x, y, z] } = find_bead(share);

                return [x, y + side * apart, main ? z : z + 0.05];
            }, main ? read_fat : undefined);
        }
    }
}

function read_notes({ line, road }: Voice, time: number): readonly number[] {
    assert(line.every > 0, 'a tune lasts');
    assert(road.long > 0, 'a tune goes somewhere');
    assert(time >= 0, 'the music starts at zero');

    const { every, items } = line;

    return items
        .map(({ from }) => ((time - from) % every + every) % every * FLOWS)
        .filter((spot) => spot < road.long);
}

export function read_swells(spots: readonly number[], end: number): Float64Array {
    assert(spots.every(Number.isFinite), 'a note is somewhere');
    assert(end > 0, 'a silent horn paints nothing');

    const gap = end / (POINTS - 1);
    const swells = new Float64Array(POINTS);

    for (const spot of spots) {
        const first = Math.max(0, Math.ceil((spot - REACH) / gap));
        const last = Math.min(POINTS - 1, Math.floor((spot + REACH) / gap));

        for (let point = first; point <= last; point += 1) {
            const swell = Math.exp(-(((point * gap - spot) / NOTE_LONG) ** 2));
            swells[point] = Math.min(1, (swells[point] ?? 0) + swell);
        }
    }

    return swells;
}

function string_beads(
    { from, road }: Voice,
    sounding: Sounding,
    spots: readonly number[],
    time: number,
): readonly Bead[] {
    assert(road.long > 0, 'a tune goes somewhere');
    assert(from.length === 3, 'a tune comes out of a horn');
    assert(sounding.grown > 0, 'a silent horn paints nothing');
    assert(spots.every(Number.isFinite), 'a note is somewhere');
    assert(time >= 0, 'the music starts at zero');

    const end = road.long * sounding.grown;
    const moved = subtract(sounding.from, from);
    const swells = read_swells(spots, end);

    return Array.from({ length: POINTS }, (_, point): Bead => {
        const far = end * point / (POINTS - 1);
        const opened = smooth(0, 5, far);
        const swell = at(swells, point);
        const thin = smooth(0, 3, far) * (1 - smooth(end - 7, end, far));
        const wave = Math.sin(far * 0.42 - time * 5.2) * 0.55 * smooth(2, LOOSE, far);
        const [x, y, z] = add(walk(road, far), scale(moved, 1 - smooth(0, LOOSE, far)));

        return {
            apart: (0.42 + 0.34 * swell) * opened,
            fat: (0.20 + 0.82 * swell) * (0.12 + 0.88 * thin),
            place: [x, y + wave * opened, z],
        };
    });
}
