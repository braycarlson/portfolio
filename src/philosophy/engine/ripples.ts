import { assert } from '@/assert';
import { create_ring_curves, read_ring, type RingCurves } from './curves';
import { mix, smooth } from './easing';

const BOB_DRAG = 0.24;
const BOB_RATE = 1.27;
const COLUMNS = 256;
const DRAG_BASE = 0.045;
const DRAG_SHORT = 0.030;
const FAR_MAX = 40;
const LATE_MAX = 48;
const PARTS = 4;
const ROWS = 176;
const WAVES = 128;
const WAVE_MAX = 5;

export const RIPPLES = Object.freeze({
    columns: COLUMNS,
    curve_reach: WAVE_MAX * FAR_MAX,
    far_max: FAR_MAX,
    late_max: LATE_MAX,
    parts: PARTS,
    rows: ROWS,
});

export type RippleKind = 'drop' | 'press';

export interface Ripple {
    readonly height: number;
    readonly slope: number;
}

const RIPPLE_NONE: Ripple = Object.freeze({ height: 0, slope: 0 });

function wave_at(index: number): number {
    assert(index < WAVES, 'the wave index is out of range');

    const wave = WAVE_MAX * (index + 0.5) / WAVES;
    assert(wave > 0, 'the wave number is not positive');

    return wave;
}

function spread_rings(curves: RingCurves): RingCurves {
    assert(curves.heights.length > 0, 'the list of wave heights is empty');

    const total = COLUMNS * WAVES;
    const heights = new Float32Array(total);
    const slopes = new Float32Array(total);

    for (let place = 0; place < total; place += 1) {
        const wave = wave_at(place % WAVES);
        const far = FAR_MAX * Math.floor(place / WAVES) / (COLUMNS - 1);
        const [height, slope] = read_ring(curves, wave * far);
        heights[place] = height;
        slopes[place] = wave * slope;
    }

    return { heights, slopes };
}

function bob_at(rate: number, late: number): number {
    assert(rate > 0, 'the rate of the wave is not positive');
    assert(late >= 0, 'the time since the push is negative');

    const real = BOB_DRAG ** 2 - BOB_RATE ** 2 + rate ** 2;
    const imaginary = 2 * BOB_DRAG * BOB_RATE;
    const size = real ** 2 + imaginary ** 2;
    const x = real / size;
    const y = imaginary / size;
    const left = Math.exp(-BOB_DRAG * late);
    const driven = left * (x * Math.sin(BOB_RATE * late) + y * Math.cos(BOB_RATE * late));
    const push = x * BOB_RATE - y * BOB_DRAG;
    const height = driven - y * Math.cos(rate * late) - push / rate * Math.sin(rate * late);
    assert(Number.isFinite(height), 'the wave height is not finite');

    return height;
}

function create_swings(row: number): readonly [Float32Array, Float32Array] {
    assert(row < ROWS, 'the row index is out of range');

    const late = LATE_MAX * row / (ROWS - 1);
    const fading = 1 - smooth(0.7, 1, row / (ROWS - 1));
    const drops = new Float32Array(WAVES);
    const presses = new Float32Array(WAVES);

    for (let index = 0; index < WAVES; index += 1) {
        const wave = wave_at(index);
        const rate = Math.sqrt(wave);
        const left = fading * Math.exp(-(DRAG_BASE + DRAG_SHORT * wave) * late);
        const share = left * Math.exp(-(wave ** 2) / 4) * WAVE_MAX / WAVES;
        drops[index] = -(wave ** 3) / 8 * share * Math.cos(rate * late);
        presses[index] = -(wave ** 2) * share * bob_at(rate, late);
    }

    return [presses, drops];
}

function create_table(curves: RingCurves): Float32Array {
    assert(curves.heights.length > 0, 'the list of wave heights is empty');

    const { heights, slopes } = spread_rings(curves);
    const table = new Float32Array(COLUMNS * ROWS * PARTS);

    for (let row = 0; row < ROWS; row += 1) {
        for (const [kind, swings] of create_swings(row).entries()) {
            for (let column = 0; column < COLUMNS; column += 1) {
                let height = 0;
                let slope = 0;

                for (let index = 0; index < WAVES; index += 1) {
                    const place = column * WAVES + index;
                    const swing = swings[index] ?? 0;
                    height += swing * (heights[place] ?? 0);
                    slope += swing * (slopes[place] ?? 0);
                }

                const place = (row * COLUMNS + column) * PARTS + kind * 2;
                table[place] = height;
                table[place + 1] = slope;
            }
        }
    }

    return level_presses(table);
}

function level_presses(table: Float32Array): Float32Array {
    assert(table.length === COLUMNS * ROWS * PARTS, 'the length of the table is incorrect');

    let deepest = 0;

    for (let place = 0; place < table.length; place += COLUMNS * PARTS) {
        deepest = Math.max(deepest, Math.abs(table[place] ?? 0));
    }

    assert(deepest > 0, 'the maximum depth of a press is not positive');

    return table.map((value, place) => (place % PARTS < 2 ? value / deepest : value));
}

export class Ripples {
    public readonly table: Float32Array;

    constructor(curves: RingCurves = create_ring_curves(RIPPLES.curve_reach)) {
        assert(curves.heights.length > 0, 'the list of wave heights is empty');

        this.table = create_table(curves);
    }

    private read(place: number, across: number, down: number): number {
        assert(place >= 0, 'the table index is negative');
        assert(across <= 1, 'the share between the columns is greater than 1');
        assert(down <= 1, 'the share between the rows is greater than 1');

        const { table } = this;
        const under = place + COLUMNS * PARTS;
        const above = mix(table[place] ?? 0, table[place + PARTS] ?? 0, across);
        const below = mix(table[under] ?? 0, table[under + PARTS] ?? 0, across);

        return mix(above, below, down);
    }

    public at(kind: RippleKind, far: number, late: number): Ripple {
        assert(kind.length > 0, 'the ripple kind is empty');
        assert(far >= 0, 'the distance is negative');
        assert(late >= 0, 'the age of the ripple is negative');

        if (far >= FAR_MAX) return RIPPLE_NONE;
        if (late >= LATE_MAX) return RIPPLE_NONE;

        const column = far / FAR_MAX * (COLUMNS - 1);
        const row = late / LATE_MAX * (ROWS - 1);
        const left = Math.min(Math.floor(column), COLUMNS - 2);
        const top = Math.min(Math.floor(row), ROWS - 2);
        const place = (top * COLUMNS + left) * PARTS + (kind === 'press' ? 0 : 2);

        return {
            height: this.read(place, column - left, row - top),
            slope: this.read(place + 1, column - left, row - top),
        };
    }
}

export function create_ripple_texture(
    gl: WebGL2RenderingContext,
    table: Float32Array,
): WebGLTexture {
    assert(!gl.isContextLost(), 'the WebGL context is lost');
    assert(table.length === COLUMNS * ROWS * PARTS, 'the length of the table is incorrect');

    const { CLAMP_TO_EDGE, FLOAT, LINEAR, RGBA, TEXTURE_2D } = gl;
    const texture = gl.createTexture();
    gl.bindTexture(TEXTURE_2D, texture);
    gl.texStorage2D(TEXTURE_2D, 1, gl.RGBA16F, COLUMNS, ROWS);
    gl.texSubImage2D(TEXTURE_2D, 0, 0, 0, COLUMNS, ROWS, RGBA, FLOAT, table);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_MIN_FILTER, LINEAR);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_MAG_FILTER, LINEAR);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_WRAP_S, CLAMP_TO_EDGE);
    gl.texParameteri(TEXTURE_2D, gl.TEXTURE_WRAP_T, CLAMP_TO_EDGE);

    return texture;
}
