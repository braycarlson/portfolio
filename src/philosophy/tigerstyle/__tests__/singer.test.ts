import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import { distance, VECTOR_ZERO } from '@/philosophy/engine/vector';
import { create_library } from './fakes';
import { attend, type Heard } from './heard';
import { read_fixed } from './joints';
import { load_skin } from './skin';
import { read_cast } from './stage';
import song from '../scenes/simplicity-and-elegance/score.json';

const FRAME = 1 / 15;
const LONG = 60_000;
const OPEN = 0.03;
const REST = 0.25;
const SHUT = 0.01;

mock.module('@/philosophy/engine/surface', () => ({ load_skin }));

const library = create_library();

afterAll(() => {
    mock.restore();
});

function is_resting(heard: readonly Heard[]): boolean {
    assert(heard.every(({ long }) => long > 0), 'the duration of a note is not positive');

    return heard.every(({ late, long }) => late < -REST || late > long + REST);
}

function is_sung({ late, long, loud }: Heard): boolean {
    assert(Number.isFinite(late), 'the time since the start of the note is not finite');
    assert(long > 0, 'the duration of the note is not positive');
    assert(loud >= 0, 'the loudness is negative');

    return loud > 0.6 && late > 0.06 && late < long - 0.02;
}

describe.each([0, 1, 2])('the singer on step %d of the page', (step) => {
    test('the mouth is open during the notes and closed during the rests', async () => {
        const show = {
            frame: FRAME,
            notes: song,
            page: 'simplicity-and-elegance',
            step,
            voices: ['voice'],
        };
        const [rested, sung]: [number[], number[]] = [[], []];

        await attend(library, show, (picture, heard) => {
            const cast = read_cast(picture, 0);
            const [head, jaw] = ['Head', 'jaw'].map((bone) => read_fixed(cast, bone, VECTOR_ZERO));
            assert(head !== undefined, 'the position of the head is missing');
            assert(jaw !== undefined, 'the position of the jaw is missing');

            const open = distance(head, jaw);

            if (heard.some(is_sung)) sung.push(open);
            else if (is_resting(heard)) rested.push(open);
            else assert(Number.isFinite(open), 'the opening of the mouth is not finite');
        });

        expect(sung.length).toBeGreaterThan(100);
        expect(Math.min(...sung)).toBeGreaterThan(OPEN);
        expect(rested.length).toBeGreaterThan(20);
        expect(Math.max(...rested)).toBeLessThan(SHUT);
    }, LONG);
});
