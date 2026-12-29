import { describe, expect, test } from 'bun:test';
import { nextTick, ref } from 'vue';
import { assert } from '@/assert';
import { visit } from '@/composables/__tests__/browser';
import { at } from '@/philosophy/engine/vector';
import { use_speech } from '../composables/use_speech';
import { PAGES } from '../content';
import {
    count_letters,
    find_lids,
    find_mouth,
    plan_speech,
    share_letters,
    type Speech,
} from '../speech';

const FRAME = 1 / 60;
const PAUSE = 0.12;
const WATCHED = 600;

const WORDS = Object.freeze(PAGES.flatMap(({ id, steps }) => (
    steps.map(({ heading, name, text }) => [`${id}: ${name}`, heading, text] as const)
)));

function count_frames(speech: Speech): readonly number[] {
    assert(speech.end > 0, 'the duration of the speech is not positive');

    const frames = Array.from({ length: Math.ceil(speech.end / FRAME) + 1 }, (_, frame) => (
        count_letters(speech, frame * FRAME)
    ));

    assert(frames.length < WATCHED / FRAME, 'the speech is too long');

    return frames;
}

function count_stops(words: string): number {
    assert(words.length > 0, 'the text is empty');

    return ['. ', '? ', '! '].reduce((sum, stop) => sum + words.split(stop).length - 1, 0);
}

describe.each(WORDS)('the speech in %s', (_, heading, text) => {
    const words = `${heading} ${text}`;
    const speech = plan_speech(words);
    const frames = count_frames(speech);

    test('the number of letters increases by at most 1 per frame', () => {
        expect(count_letters(speech, -FRAME)).toBe(0);
        expect(at(frames, 0)).toBe(1);
        expect(at(frames, frames.length - 1)).toBe(words.length);
        expect(frames.every((count, index) => count - (frames[index - 1] ?? 1) <= 1)).toBe(true);
        expect(frames.every((count, index) => count >= (frames[index - 1] ?? 0))).toBe(true);
    });

    test('pauses for at least 0.3 seconds only at the end of each sentence', () => {
        const rests = new Set(frames.filter((count, index) => (
            count < words.length && count === frames[index + Math.round(0.3 / FRAME)]
        )));

        expect(rests.size).toBe(count_stops(words));
        expect([...rests].every((count) => '.?!'.includes(at(words, count - 1)))).toBe(true);
    });

    test('shows more than 25 letters per second on average', () => {
        expect(speech.end).toBeLessThan(words.length / 25);
    });

    test('the mouth moves during letters and is closed during pauses', () => {
        const spoken = frames.map((__, index) => find_mouth(speech, index * FRAME));
        const near = Math.round(PAUSE / FRAME);

        const quiet = spoken.filter((___, index) => (
            index >= near && frames[index - near] === frames[index + near]
        ));

        expect(quiet.length).toBeGreaterThanOrEqual(count_stops(words) * 5);
        expect(quiet.every((mouth) => mouth === 'calm')).toBe(true);
        expect(new Set(spoken).size).toBeGreaterThan(2);
        expect(find_mouth(speech, -FRAME)).toBe('smile');
        expect(find_mouth(speech, speech.end)).toBe('smile');
    });

    test('the mouth is half open between closed and open', () => {
        const spoken = frames.map((__, index) => find_mouth(speech, index * FRAME));

        const jumps = spoken.slice(1).filter((mouth, index) => {
            const pair = [mouth, at(spoken, index)];

            return pair.includes('calm') && (pair.includes('open') || pair.includes('round'));
        });

        expect(jumps).toEqual([]);
        expect(spoken).toContain('small');
    });

    test('no open mouth shape is repeated in consecutive beats', () => {
        const { mouths } = speech;
        const spoken = mouths.map((mouth) => (mouth === 'calm' ? null : mouth));
        const held = spoken.filter((mouth, index) => mouth && mouth === spoken[index - 1]);

        expect(held).toEqual([]);
        expect(mouths).not.toContain('smile');
    });

    test('share_letters splits the letters over the lines in order', () => {
        const middle = Math.floor(text.length / 2);
        const lines = [`${heading} `, text.slice(0, middle), text.slice(middle)];

        for (let count = 0; count <= words.length; count += 1) {
            const shares = share_letters(lines, count);
            const said = lines.map((line, index) => line.slice(0, at(shares, index)));

            expect(said.join('')).toBe(words.slice(0, count));
        }
    });
});

describe('find_lids', () => {
    const lids = Array.from({ length: WATCHED / FRAME }, (_, frame) => find_lids(frame * FRAME));

    test('returns one blink per 3 to 5 seconds on average', () => {
        const blinks = lids.filter((now, index) => now === 'shut' && lids[index - 1] !== 'shut');

        expect(blinks.length).toBeGreaterThan(WATCHED / 5);
        expect(blinks.length).toBeLessThan(WATCHED / 3);
        expect(lids.filter((now) => now === 'open').length / lids.length).toBeGreaterThan(0.93);
    });

    test('returns half between open and shut', () => {
        const jumps = lids.filter((now, index) => {
            const pair = [now, lids[index - 1] ?? now];

            return pair.includes('open') && pair.includes('shut');
        });

        expect(jumps).toEqual([]);
        expect(at(lids, 0)).toBe('open');
    });
});

describe('use_speech', () => {
    function listen(is_still: boolean): ReturnType<typeof visit<ReturnType<typeof use_speech>>> {
        assert(typeof is_still === 'boolean', 'the still flag is not a boolean');

        return visit(() => use_speech(words, ref(is_still)));
    }

    const words = ref('One. Two.');

    test('advance shows all letters after the full duration', () => {
        const { leave, state } = listen(false);
        expect([state.letters.value, state.is_over.value]).toEqual([0, false]);

        for (let frame = 0; frame < 3 / FRAME; frame += 1) state.advance(FRAME);

        expect([state.letters.value, state.is_over.value]).toEqual([9, true]);
        expect(state.finish()).toBe(false);
        leave();
    });

    test('finish shows all letters and returns true only the first time', () => {
        const { leave, state } = listen(false);
        state.advance(0.3);
        expect(state.letters.value).toBeGreaterThan(0);
        expect(state.is_over.value).toBe(false);
        expect(state.finish()).toBe(true);
        expect([state.letters.value, state.mouth.value]).toEqual([9, 'smile']);
        expect(state.finish()).toBe(false);
        leave();
    });

    test('starts again when the text changes', async () => {
        const { leave, state } = listen(false);
        state.finish();
        words.value = 'Three.';
        await nextTick();
        expect([state.letters.value, state.is_over.value]).toEqual([0, false]);
        state.advance(1);
        expect(state.letters.value).toBe(6);
        words.value = 'One. Two.';
        await nextTick();
        leave();
    });

    test('shows all letters without motion when is_still is true', () => {
        const { leave, state } = listen(true);
        state.advance(1000);
        expect([state.letters.value, state.is_over.value]).toEqual([9, true]);
        expect([state.lids.value, state.mouth.value]).toEqual(['open', 'smile']);
        expect(state.finish()).toBe(false);
        leave();
    });
});
