import { afterEach, describe, expect, test, vi } from 'bun:test';
import { effectScope, shallowRef } from 'vue';
import { assert } from '@/assert';
import { close_browser } from '@/composables/__tests__/browser';
import { at } from '@/philosophy/engine/vector';
import { use_glow } from '../use_glow';

const CALM = '(prefers-reduced-motion: reduce)';
const HANDHELD = '(hover: none), (pointer: coarse)';
const LAMP = Object.freeze({ falls: 5, rises: 18, steady: 0.5 });
const REFRESHES = 120;

type Frame = (now: number) => void;

class FakeWindow {
    private readonly frames: Frame[] = [];
    private now = 1000;
    private readonly queries: readonly string[];

    constructor(queries: readonly string[]) {
        assert(Array.isArray(queries), 'a window answers some queries');
        assert(queries.every((query) => query.length > 0), 'a query asks for something');

        this.queries = queries;
        const answer = this.answer.bind(this);
        vi.stubGlobal('matchMedia', answer);

        vi.stubGlobal('window', {
            'cancelAnimationFrame': this.forget.bind(this),
            'matchMedia': answer,
            'requestAnimationFrame': this.wait.bind(this),
        });
    }

    private answer(query: string): EventTarget & { matches: boolean } {
        assert(query.length > 0, 'a query asks for something');

        return Object.assign(new EventTarget(), { matches: this.queries.includes(query) });
    }

    private forget(): void {
        this.frames.length = 0;
    }

    private wait(frame: Frame): number {
        assert(typeof frame === 'function', 'nobody waits for the screen');

        return this.frames.push(frame);
    }

    public pass(seconds: number): void {
        assert(seconds > 0, 'no time passes');

        for (let refresh = 0; refresh < seconds * REFRESHES; refresh += 1) {
            this.now += 1000 / REFRESHES;

            for (const frame of this.frames.splice(0)) frame(this.now);
        }
    }
}

function light(queries: readonly string[], read: () => number) {
    assert(Array.isArray(queries), 'a window answers some queries');
    assert(typeof read === 'function', 'the lamp follows nothing');

    const fake_window = new FakeWindow(queries);
    const lit = shallowRef(true);
    const shown: number[] = [];
    const element = shallowRef({ style: { 'setProperty': note } } as unknown as HTMLElement);

    function is_lit(): boolean {
        return lit.value;
    }

    function note(name: string, value: string): void {
        assert(name === '--glow', 'only the light of the lamp changes');
        assert(value.length > 0, 'the light has a value');

        shown.push(Number(value));
    }

    effectScope().run(() => { use_glow(element, { ...LAMP, is_lit, read }); });

    return { fake_window, lit, shown };
}

describe('the lamp beside the sound', () => {
    afterEach(close_browser);

    test.each([
        ['a phone', [HANDHELD], 10, 12],
        ['a computer', [], 115, 120],
    ] as const)('of %s changes as often as it can afford', (_, queries, least, most) => {
        let turn = 0;

        const { fake_window, shown } = light(queries, () => {
            turn += 1;

            return turn % 2;
        });

        fake_window.pass(4);
        expect(shown.length / 4).toBeGreaterThanOrEqual(least);
        expect(shown.length / 4).toBeLessThanOrEqual(most);
    });

    test.each([
        ['a phone', [HANDHELD]],
        ['a computer', []],
    ] as const)('of %s grows as bright as the sound is loud', (_, queries) => {
        const { fake_window, shown } = light(queries, () => 0.8);
        fake_window.pass(2);
        expect(at(shown, shown.length - 1)).toBeCloseTo(0.8, 1);
        expect(shown).toEqual(shown.toSorted((one, other) => one - other));
    });

    test('goes dark with the sound, and then nothing changes', () => {
        const { fake_window, lit, shown } = light([HANDHELD], () => 0.8);
        fake_window.pass(1);
        lit.value = false;
        fake_window.pass(1);
        expect(shown.at(-1)).toBe(0);

        const { length } = shown;
        fake_window.pass(1);
        expect(shown).toHaveLength(length);
    });

    test('is steady for whoever wants less motion', () => {
        let turn = 0;

        const { fake_window, shown } = light([CALM], () => {
            turn += 1;

            return turn % 2;
        });

        fake_window.pass(2);
        const { length } = shown;
        fake_window.pass(1);
        expect(shown).toHaveLength(length);
        expect(shown.at(-1)).toBeCloseTo(LAMP.steady, 1);
    });
});
