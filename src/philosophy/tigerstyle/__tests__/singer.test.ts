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
    assert(heard.every(({ long }) => long > 0), 'a note is sung for a while');

    return heard.every(({ late, long }) => late < -REST || late > long + REST);
}

function is_sung({ late, long, loud }: Heard): boolean {
    assert(Number.isFinite(late), 'a note is heard at some time');
    assert(long > 0, 'a note is sung for a while');
    assert(loud >= 0, 'nobody sings quieter than nothing');

    return loud > 0.6 && late > 0.06 && late < long - 0.02;
}

describe.each([0, 1, 2])('the singer on step %d of her page', (step) => {
    test('opens her mouth for every note and shuts it in the rests', async () => {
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
            assert(head !== undefined, 'a singer has a head');
            assert(jaw !== undefined, 'a singer has a jaw');

            const open = distance(head, jaw);

            if (heard.some(is_sung)) sung.push(open);
            else if (is_resting(heard)) rested.push(open);
            else assert(open >= 0, 'the lips never cross');
        });

        expect(sung.length).toBeGreaterThan(100);
        expect(Math.min(...sung)).toBeGreaterThan(OPEN);
        expect(rested.length).toBeGreaterThan(20);
        expect(Math.max(...rested)).toBeLessThan(SHUT);
    }, LONG);
});
