import { afterAll, expect, mock, test } from 'bun:test';
import { at, distance, VECTOR_ZERO } from '@/philosophy/engine/vector';
import { load_scene } from '../scenes';
import { load_program } from '../scenes/programs';
import { FRAME } from './chance';
import { create_library } from './fakes';
import { play_run, read_cast } from './stage';

const SECONDS = 40;

afterAll(() => { mock.restore(); });

test('the smoke of the opening rises from the cigarette and nobody blows it', async () => {
    const [{ sheet }, scene] = await Promise.all([
        load_program('opening'),
        load_scene('opening', create_library()),
    ]);
    let smoked = 0;

    play_run(scene, { frame: FRAME, seconds: SECONDS, started: 0, step: 0 }, (picture) => {
        expect(picture.smokes).toHaveLength(1);

        const { breath, from, push } = at(picture.smokes, 0);
        const ember = read_cast(picture, 0).read_spot('ember');
        smoked = Math.max(smoked, breath);

        expect(distance(from, ember)).toBeLessThan(1e-6);
        expect(push).toEqual(VECTOR_ZERO);
    });

    expect(smoked).toBeGreaterThan(0.5);
    expect(sheet.flat().filter(({ name }) => name.includes('breath'))).toEqual([]);
});
