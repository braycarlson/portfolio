import { clamp, smooth } from '@/explainers/engine/easing';
import { add, at, distance, scale, subtract, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { BEAT } from '../../band/groove';
import { survey, walk, type Road } from '../../engine/path';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';

const FACING: Vector = Object.freeze([0, 0.1, 1] as const);
const FLOWS = 13;
const LOOSE = 11;
const NEAR = 2.1;
const NOTE_LONG = 1.5;
const POINTS = 240;
const STRANDS = 3;

const CREAM = 0;
const GOLD = 7;
const PINK = 4;

interface Voice {
    readonly beats: number;
    readonly from: Vector;
    readonly notes: readonly number[];
    readonly road: Road;
    readonly tone: number;
    readonly trim: number;
}

const SAXOPHONE: Voice = create_voice(PINK, GOLD, [
    0, 0.67, 1, 2.67, 3, 4.33, 5, 5.67, 8, 8.67, 9, 10.67, 11.33, 12, 13, 14.67,
], [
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

const TRUMPET: Voice = create_voice(GOLD, CREAM, [
    1.33, 2, 3.67, 4, 6, 6.67, 7, 7.67, 9.67, 10, 12.67, 13.33, 14, 15,
], [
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

const VOICES = Object.freeze([SAXOPHONE, TRUMPET] as const);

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
    notes: readonly number[],
    points: readonly Vector[],
): Voice {
    assert(tone >= 0, 'the tones are counted from zero');
    assert(trim >= 0, 'the tones are counted from zero');
    assert(notes.length > 1, 'a tune has more than one note');
    assert(points.length > 2, 'a tune goes somewhere');

    return Object.freeze({
        beats: 16,
        from: at(points, 0),
        notes: Object.freeze(notes),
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

        const { road, tone, trim } = voice;
        const end = road.long * sounding.grown;
        const moved = subtract(sounding.from, voice.from);

        for (let strand = 0; strand < STRANDS; strand += 1) {
            const side = strand - 1;
            const main = strand === 1;

            function swell(share: number): number {
                assert(share >= 0, 'a tune starts at the horn');

                if (!main) return 1;

                const far = share * end;
                const thin = smooth(0, 3, far) * (1 - smooth(end - 7, end, far));
                const fat = (0.20 + 0.82 * read_swell(spots, far)) * (0.12 + 0.88 * thin);
                assert(fat > 0, 'a line is never thinner than nothing');

                return fat;
            }

            this.ink.lay({
                facing: FACING,
                group: 0,
                seed: 0.21 + strand * 0.3,
                tone: main ? tone : trim,
                width: main ? 1 : 0.13,
            }, (share) => {
                const far = share * end;
                const wave = Math.sin(far * 0.42 - time * 5.2) * 0.55 * smooth(2, LOOSE, far);
                const apart = side * (0.42 + 0.34 * read_swell(spots, far));
                const held = 1 - smooth(0, LOOSE, far);

                return add(
                    add(walk(road, far), scale(moved, held)),
                    [0, (wave + apart) * smooth(0, 5, far), main ? 0 : 0.05],
                );
            }, swell);
        }
    }
}

function read_notes({ beats, notes, road }: Voice, time: number): readonly number[] {
    assert(beats > 0, 'a tune lasts');
    assert(notes.length > 1, 'a tune has more than one note');
    assert(road.long > 0, 'a tune goes somewhere');
    assert(time >= 0, 'the music starts at zero');

    const long = beats * BEAT;

    return notes
        .map((note) => ((time - note * BEAT) % long + long) % long * FLOWS)
        .filter((spot) => spot < road.long);
}

function read_swell(spots: readonly number[], far: number): number {
    assert(spots.every(Number.isFinite), 'a note is somewhere');
    assert(far >= 0, 'a tune starts at the horn');

    let swell = 0;

    for (const spot of spots) swell += Math.exp(-(((far - spot) / NOTE_LONG) ** 2));

    const most = clamp(swell, 0, 1);
    assert(most <= 1, 'a note is only so loud');

    return most;
}
