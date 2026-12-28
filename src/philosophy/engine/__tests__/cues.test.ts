import { describe, expect, test } from 'bun:test';
import { Cues } from '../cues';
import { Pond } from '../pond';

describe('cues', () => {
    test('are taken once', () => {
        const cues = new Cues();
        cues.add('stone', [1, 2, 3], 0.8, { late: 0.004, stone: 5 });
        const [first, second] = [cues.take(), cues.take()];

        expect(first.cues).toEqual([
            { force: 0.8, kind: 'stone', late: 0.004, spot: [1, 2, 3], stone: 5, worn: 0 },
        ]);

        expect(second.cues).toEqual([]);
    });

    test('start with a cut and have another one after every jump', () => {
        const cues = new Cues();
        const cuts = [cues.take().cuts, cues.take().cuts];
        cues.add('stone', [0, 0, 0], 1);
        cues.flow('air', 0.5);
        cues.clear();
        const jumped = cues.take();

        expect([...cuts, jumped.cuts, cues.take().cuts]).toEqual([true, false, true, false]);
        expect(jumped.cues).toEqual([]);
        expect(jumped.flows.air).toBe(0);
    });

    test('add up what goes on sounding and forget it when it is taken', () => {
        const cues = new Cues();
        cues.flow('grind', 0.25);
        cues.flow('grind', 0.5);
        cues.flow('stream', 1);

        expect(cues.take().flows).toEqual({ air: 0, grind: 0.75, stream: 1 });
        expect(cues.take().flows).toEqual({ air: 0, grind: 0, stream: 0 });
    });

    test('are never more than anyone can hear at once', () => {
        const cues = new Cues();

        for (let count = 0; count < 500; count += 1) cues.add('drop', [0, 0, 0], 0.2);

        expect(cues.take().cues.length).toBe(64);
    });

    test('are gone when the water is made still', () => {
        const pond = new Pond();
        pond.cues.take();
        pond.cues.add('drop', [0, 0, 0], 0.2);
        pond.reset();
        const { cues, cuts } = pond.cues.take();

        expect(cues).toEqual([]);
        expect(cuts).toBe(true);
    });
});
