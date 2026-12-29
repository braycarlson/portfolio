import { assert } from '@/assert';
import { mix, smooth } from '@/philosophy/engine/easing';
import { add, at, scale, subtract, type Vector } from '@/philosophy/engine/vector';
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
const SHADES = 12;
const SHADES_FROM = 4;
const SHADES_TO = -11;
const STRANDS = 3;

const CREAM = 0;
const GOLD = 7;
const PINK = 4;

const LIGHT_BEHIND = 0.5;

interface Bead {
    readonly apart: number;
    readonly fat: number;
    readonly place: Vector;
    readonly shade: number;
}

interface Voice {
    readonly from: Vector;
    readonly line: Line;
    readonly road: Road;
    readonly tone: number;
    readonly trim: number;
}

const LOW: Voice = create_voice(PINK, GOLD, SAXOPHONE, [
    [24.8, 11.5, 11.1],
    [23.9, 12.8, 9.3],
    [23.9, 14.3, 5.5],
    [24.2, 15.7, 0.5],
    [24.2, 16.4, -5],
    [23.9, 17.2, -10.4],
    [22.2, 19.8, -12],
    [19, 23.1, -12.2],
    [14.5, 24.7, -12.2],
    [9.5, 22.7, -12.2],
    [3.7, 23.9, -12.2],
    [-2.6, 22.2, -12.2],
    [-9, 22.2, -13.2],
    [-17, 25.5, -15.6],
    [-28.2, 29.1, -20],
]);

const HIGH: Voice = create_voice(GOLD, CREAM, TRUMPET, [
    [29, 15.1, 4.5],
    [31.4, 18.4, -1.4],
    [33, 23, -6.8],
    [31.6, 26.6, -11.2],
    [25.6, 25.6, -12.4],
    [19.4, 22.6, -12.4],
    [13, 24.6, -12.4],
    [6.6, 26.6, -12.4],
    [0.2, 23.8, -12.4],
    [-6.2, 25, -12.4],
    [-13, 25.6, -13.6],
    [-21, 23.6, -16],
    [-31, 25.6, -20],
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
    assert(tone >= 0, 'the tone index is negative');
    assert(trim >= 0, 'the tone index of the trim is negative');
    assert(line.items.length > 1, 'the line has fewer than 2 items');
    assert(points.length > 2, 'the path has fewer than 3 points');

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
        assert(library !== null, 'the library is null');

        const shades = Array.from({ length: SHADES }, (_, shade) => `tune_${shade}`);

        this.ink = library.ink('tune', {
            points: POINTS,
            strokes: VOICES.length * STRANDS,
        }, shades);
    }

    public flow(time: number, light: number, soundings: readonly Sounding[]): void {
        assert(time >= 0, 'the time is negative');
        assert(light >= 0, 'the light level is negative');
        assert(soundings.length === VOICES.length, 'the numbers of soundings and voices differ');

        this.ink.clear();

        for (let shade = 0; shade < SHADES; shade += 1) {
            const share = shade / (SHADES - 1);
            this.ink.level(`tune_${shade}`, { light: light * mix(LIGHT_BEHIND, 1, share) });
        }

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
        assert(place.length === 3, 'the lamp position does not have 3 coordinates');

        let best: Heard | null = null;

        for (const heard of this.heard) {
            const [x, y] = subtract(heard.place, place);
            const far = Math.hypot(x, y);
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
        assert(voice.road.long > 0, 'the length of the road is not positive');
        assert(sounding.grown > 0, 'the growth of the sounding is not positive');
        assert(spots.every(Number.isFinite), 'a note position is not finite');
        assert(time >= 0, 'the time is negative');

        const { tone, trim } = voice;
        const beads = string_beads(voice, sounding, spots, time);

        function find_bead(share: number): Bead {
            assert(share >= 0, 'the share is negative');

            return at(beads, Math.round(share * (POINTS - 1)));
        }

        function read_fat(share: number): number {
            assert(share >= 0, 'the share is negative');

            const { fat } = find_bead(share);
            assert(fat > 0, 'the line width is not positive');

            return fat;
        }

        function read_shade(share: number): number {
            assert(share >= 0, 'the share is negative');

            const { shade } = find_bead(share);
            assert(shade < SHADES, 'the shade index is out of range');

            return shade;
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
            }, main ? read_fat : undefined, read_shade);
        }
    }
}

function read_notes({ line, road }: Voice, time: number): readonly number[] {
    assert(line.every > 0, 'the loop length is not positive');
    assert(road.long > 0, 'the length of the road is not positive');
    assert(time >= 0, 'the time is negative');

    const { every, items } = line;

    return items
        .map(({ from }) => ((time - from) % every + every) % every * FLOWS)
        .filter((spot) => spot < road.long);
}

export function read_swells(spots: readonly number[], end: number): Float64Array {
    assert(spots.every(Number.isFinite), 'a note position is not finite');
    assert(end > 0, 'the end of the line is not positive');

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
    assert(road.long > 0, 'the length of the road is not positive');
    assert(from.length === 3, 'the start position does not have 3 coordinates');
    assert(sounding.grown > 0, 'the growth of the sounding is not positive');
    assert(spots.every(Number.isFinite), 'a note position is not finite');
    assert(time >= 0, 'the time is negative');

    const end = road.long * sounding.grown;
    const moved = subtract(sounding.from, from);
    const swells = read_swells(spots, end);

    return Array.from({ length: POINTS }, (_, point): Bead => {
        const far = end * point / (POINTS - 1);
        const opened = smooth(0, 5, far);
        const swell = at(swells, point);
        const thin = smooth(0, 3, far) * (1 - smooth(end - 7, end, far));
        const sway = mix(0.2, 0.55, smooth(14, 28, far)) * smooth(2, LOOSE, far);
        const wave = Math.sin(far * 0.42 - time * 5.2) * sway;
        const [x, y, z] = add(walk(road, far), scale(moved, 1 - smooth(0, LOOSE, far)));

        return {
            apart: (0.42 + 0.34 * swell) * opened,
            fat: (0.20 + 0.82 * swell) * (0.12 + 0.88 * thin),
            place: [x, y + wave * opened, z],
            shade: Math.round(smooth(SHADES_TO, SHADES_FROM, z) * (SHADES - 1)),
        };
    });
}
