import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import { create_random } from '@/philosophy/engine/random';
import { at, type Vector } from '@/philosophy/engine/vector';
import type { Ink } from '../../engine/ink';
import type { Library } from '../../engine/library';

const FLOOR = 0.12;
const HIGH = 38;
const PIECES = 230;
const POINTS = 5;
const REST = 5;
const TONES = Object.freeze([0, 1, 3, 4, 5, 7] as const);

interface Piece {
    readonly drift: number;
    readonly long: number;
    readonly pace: number;
    readonly phase: number;
    readonly place: Vector;
    readonly spin: number;
    readonly tone: number;
    readonly wait: number;
}

const PIECES_ALL: readonly Piece[] = Object.freeze(scatter());

function scatter(): readonly Piece[] {
    const random = create_random(41);

    const pieces = Array.from({ length: PIECES }, (_, index): Piece => Object.freeze({
        drift: 0.6 + random() * 1.3,
        long: 0.42 + random() * 0.4,
        pace: 5.2 + random() * 3.4,
        phase: random() * Math.PI * 2,
        place: Object.freeze([-13 + random() * 54, HIGH, -6 + random() * 21] as const),
        spin: 1.8 + random() * 3.4,
        tone: at(TONES, index % TONES.length),
        wait: random() * random() * 7,
    }));
    assert(pieces.every(({ wait }) => wait >= 0), 'the wait time of a piece is negative');

    return pieces;
}

export class Confetti {
    public readonly ink: Ink;

    constructor(library: Library) {
        assert(library !== null, 'the library is null');

        this.ink = library.ink('confetti', { points: POINTS, strokes: PIECES }, ['confetti']);
    }

    public fall(time: number, light: number): void {
        assert(Number.isFinite(time), 'the time is not finite');
        assert(light >= 0, 'the light level is negative');

        this.ink.clear();
        this.ink.level('confetti', { light });

        for (const piece of PIECES_ALL) this.drop(piece, time - piece.wait);
    }

    private drop(piece: Piece, time: number): void {
        assert(piece.pace > 0, 'the fall speed of the piece is not positive');
        assert(Number.isFinite(time), 'the time is not finite');

        if (time < 0) return;

        const { drift, long, pace, phase, place: [x, high, z], spin, tone } = piece;
        const lasts = high / pace;
        const spent = time % (lasts + REST);
        const falls = Math.min(spent, lasts);
        const landed = smooth(lasts - 0.25, lasts, spent);
        const turned = falls * spin + phase;
        const size = long * (1 - smooth(lasts + REST - 0.6, lasts + REST, spent));
        const middle: Vector = [
            x + Math.sin(falls * 1.7 + phase) * drift,
            Math.max(FLOOR, high - falls * pace + Math.sin(falls * 3.4 + phase) * 0.3),
            z + Math.cos(falls * 1.3 + phase) * drift * 0.7,
        ];
        const lean = Math.sin(turned * 0.7) * (1 - landed);
        const way: Vector = [Math.cos(turned * 0.7), lean, 0];
        const wide = 0.12 + 0.26 * Math.abs(Math.cos(turned)) * (1 - landed * 0.4);

        this.ink.lay({
            facing: [0, landed * 0.8, 1 - landed * 0.4],
            group: 0,
            seed: phase / 7,
            tone,
            width: wide * Math.min(1, size * 4),
        }, (share) => [
            middle[0] + way[0] * (share - 0.5) * size,
            middle[1] + way[1] * (share - 0.5) * size + Math.sin(share * Math.PI) * 0.05,
            middle[2],
        ]);
    }
}
