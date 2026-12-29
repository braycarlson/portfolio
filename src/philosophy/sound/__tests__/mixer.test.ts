import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { SOUNDS } from '../catalog';
import { Mixer, type Voice } from '../mixer';
import { FakeContext, fill_library, next_of, type FakeNode } from './audio';

const DROP: Voice = Object.freeze({ gain: 0.5, index: 2, name: 'drop', pan: 0.3, rate: 1.2 });

function reaches(from: FakeNode, goal: FakeNode): boolean {
    assert(from.context === goal.context, 'the nodes have different contexts');

    const { nodes } = from.context;
    let reached: readonly FakeNode[] = [from];

    for (let guard = 0; guard <= nodes.length; guard += 1) {
        if (reached.includes(goal)) return true;

        const next = reached.flatMap(({ outs }) => [...outs]).filter((out) => 'kind' in out);
        reached = [...new Set([...reached, ...next])] as readonly FakeNode[];
    }

    return false;
}

function set_up() {
    const context = new FakeContext();
    const library = fill_library();
    const mixer = new Mixer(context as unknown as AudioContext, library);
    assert(context.nodes.length > 0, 'the context has no nodes');

    return { context, library, mixer };
}

describe('Library', () => {
    test('find returns the added samples of a sound', () => {
        const { library } = set_up();

        for (const [place, { index, name }] of SOUNDS.entries()) {
            if (name === 'room') continue;

            const buffer = library.find({ index, name });

            expect(buffer.getChannelData(0)[0]).toBe(place + 1);
        }
    });

    test('combines both channels of the room in 1 buffer', () => {
        const { library } = set_up();
        const room = library.find({ index: 0, name: 'room' });
        const [left, right] = [0, 1].map((side) => at([...room.getChannelData(side)], 0));

        expect(room.numberOfChannels).toBe(2);
        expect(Number(right) - Number(left)).toBe(1);
    });
});

describe('Mixer', () => {
    test('play starts a voice with its gain, rate, pan and start time', () => {
        const { context, library, mixer } = set_up();
        mixer.play(DROP, 1.5);
        const source = at(context.find('source'), 0);
        const level = next_of(source);
        const panner = next_of(level);

        expect(source.started).toBe(1.5);
        expect(source.buffer as unknown).toBe(library.find({ index: 2, name: 'drop' }));
        expect(source.playbackRate.value).toBe(1.2);
        expect(level.gain.value).toBe(0.5);
        expect(panner.pan.value).toBe(0.3);
        expect(reaches(source, context.destination)).toBe(true);
    });

    test('is silent before the first fade', () => {
        const { context, mixer } = set_up();
        const before = context.find('gain').filter(({ gain }) => gain.value === 0);
        mixer.fade(1, 0, 2);
        const after = context.find('gain').filter(({ gain }) => gain.value === 0);

        expect(before.length).toBe(1);
        expect(after.length).toBe(0);
    });

    test('limits the number of simultaneous voices of a sound', () => {
        const { context, mixer } = set_up();

        for (let count = 0; count < 8; count += 1) mixer.play({ ...DROP, name: 'plunge' }, 1);

        expect(context.find('source').length).toBe(4);

        mixer.play({ ...DROP, name: 'plunge' }, 9);

        expect(context.find('source').length).toBe(5);
    });

    test('cut stops only the voices that are already playing', () => {
        const { context, mixer } = set_up();
        mixer.play(DROP, 1);
        mixer.play(DROP, 1.002);
        mixer.cut(1.004);
        mixer.play(DROP, 1.1);
        const stops = context.find('source').map(({ stopped }) => stopped !== null);

        expect(stops).toEqual([true, true, false]);
    });

    test('furnish splits the room into 4 consecutive parts', () => {
        const { context, library, mixer } = set_up();
        const steps = Array.from({ length: 6 }, () => mixer.furnish());
        const whole = library.find({ index: 0, name: 'room' });

        const parts = context.find('convolver').map(({ buffer }) => {
            assert(buffer !== null, 'the buffer of a convolver is null');

            return buffer;
        });

        const delays = context.find('delay').map((delay) => delay.delayTime.value);
        const joined = parts.flatMap((part) => [...part.getChannelData(1)]);
        const lengths = parts.map(({ duration }) => duration);
        const starts = lengths.map((_, index) => {
            return lengths.slice(0, index).reduce((sum, seconds) => sum + seconds, 0);
        });

        expect(steps).toEqual([false, false, false, true, true, true]);
        expect(joined).toEqual([...whole.getChannelData(1)]);

        for (const [index, delay] of delays.entries()) {
            expect(delay).toBeCloseTo(at(starts, index), 9);
        }
    });

    test('the shaper limits loud samples without clipping', () => {
        const { context } = set_up();
        const { curve } = at(context.find('shaper'), 0) as unknown as { curve: Float32Array };
        const middle = (curve.length - 1) / 2;
        const heights = [0.1, 0.5, 1, 2, 4].map((height) => {
            return at([...curve], Math.round(middle * (1 + height / 4)));
        });

        const sorted = [...heights].sort((low, high) => low - high);

        expect(at(heights, 0)).toBeCloseTo(0.1, 2);
        expect(at(heights, 1)).toBeCloseTo(0.5, 2);
        expect(Math.max(...heights)).toBeLessThanOrEqual(1);
        expect(sorted).toEqual(heights);
    });
});
