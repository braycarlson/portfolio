import { assert } from '@/utils/assert';

export interface Spectrum {
    readonly imaginary: Float64Array;
    readonly real: Float64Array;
}

function create_turns(length: number): Spectrum {
    assert(is_power_of_two(length), 'only a power of two can be halved to the end');

    const half = length / 2;
    const imaginary = new Float64Array(half);
    const real = new Float64Array(half);

    for (let step = 0; step < half; step += 1) {
        const turn = -2 * Math.PI * step / length;
        imaginary[step] = Math.sin(turn);
        real[step] = Math.cos(turn);
    }

    return { imaginary, real };
}

function is_power_of_two(value: number): boolean {
    assert(Number.isInteger(value), 'a length is a whole number');

    return value > 1 ? Number.isInteger(Math.log2(value)) : false;
}

function join({ imaginary, real }: Spectrum, turns: Spectrum, size: number): void {
    assert(real.length === imaginary.length, 'both halves are equally long');
    assert(turns.real.length === real.length / 2, 'the turns belong to another length');
    assert(size <= real.length, 'the parts are longer than the whole');

    const { length } = real;
    const half = size / 2;
    const stride = length / size;

    for (let first = 0; first < length; first += size) {
        for (let step = 0; step < half; step += 1) {
            const low = first + step;
            const high = low + half;
            const across = turns.real[step * stride] ?? 0;
            const along = turns.imaginary[step * stride] ?? 0;
            const [x, y] = [real[high] ?? 0, imaginary[high] ?? 0];
            const [turned_x, turned_y] = [x * across - y * along, x * along + y * across];
            const [kept_x, kept_y] = [real[low] ?? 0, imaginary[low] ?? 0];
            imaginary[high] = kept_y - turned_y;
            imaginary[low] = kept_y + turned_y;
            real[high] = kept_x - turned_x;
            real[low] = kept_x + turned_x;
        }
    }
}

function reorder({ imaginary, real }: Spectrum): void {
    assert(real.length === imaginary.length, 'both halves are equally long');

    const { length } = real;
    let mirrored = 0;

    for (let index = 1; index < length; index += 1) {
        let bit = length >> 1;

        while ((mirrored & bit) !== 0) {
            mirrored ^= bit;
            bit >>= 1;
        }

        mirrored |= bit;

        if (index >= mirrored) continue;

        const [x, y] = [real[index] ?? 0, imaginary[index] ?? 0];
        imaginary[index] = imaginary[mirrored] ?? 0;
        imaginary[mirrored] = y;
        real[index] = real[mirrored] ?? 0;
        real[mirrored] = x;
    }
}

export function transform(spectrum: Spectrum): void {
    assert(spectrum.real.length > 1, 'there is nothing to transform');
    assert(spectrum.real.length === spectrum.imaginary.length, 'both halves are equally long');

    const { length } = spectrum.real;
    assert(is_power_of_two(length), 'only a power of two can be halved to the end');

    const turns = create_turns(length);
    reorder(spectrum);

    for (let size = 2; size <= length; size *= 2) join(spectrum, turns, size);
}
