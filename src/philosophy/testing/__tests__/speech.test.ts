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
    assert(speech.end > 0, 'nobody says nothing');

    const frames = Array.from({ length: Math.ceil(speech.end / FRAME) + 1 }, (_, frame) => (
        count_letters(speech, frame * FRAME)
    ));

    assert(frames.length < WATCHED / FRAME, 'the speech never ends');

    return frames;
}

function count_stops(words: string): number {
    assert(words.length > 0, 'nobody says nothing');

    return ['. ', '? ', '! '].reduce((sum, stop) => sum + words.split(stop).length - 1, 0);
}

describe.each(WORDS)('what he says in %s', (_, heading, text) => {
    const words = `${heading} ${text}`;
    const speech = plan_speech(words);
    const frames = count_frames(speech);

    test('comes one letter after the other, from the first to the last', () => {
        expect(count_letters(speech, -FRAME)).toBe(0);
        expect(at(frames, 0)).toBe(1);
        expect(at(frames, frames.length - 1)).toBe(words.length);
        expect(frames.every((count, index) => count - (frames[index - 1] ?? 1) <= 1)).toBe(true);
        expect(frames.every((count, index) => count >= (frames[index - 1] ?? 0))).toBe(true);
    });

    test('rests after every sentence, and only there for long', () => {
        const rests = new Set(frames.filter((count, index) => (
            count < words.length && count === frames[index + Math.round(0.3 / FRAME)]
        )));

        expect(rests.size).toBe(count_stops(words));
        expect([...rests].every((count) => '.?!'.includes(at(words, count - 1)))).toBe(true);
    });

    test('is over before the reader waits for it', () => {
        expect(speech.end).toBeLessThan(words.length / 25);
    });

    test('moves his mouth while there are letters and closes it in the middle of a pause', () => {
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

    test('opens and closes his mouth by way of the half-open one', () => {
        const spoken = frames.map((__, index) => find_mouth(speech, index * FRAME));

        const jumps = spoken.slice(1).filter((mouth, index) => {
            const pair = [mouth, at(spoken, index)];

            return pair.includes('calm') && (pair.includes('open') || pair.includes('round'));
        });

        expect(jumps).toEqual([]);
        expect(spoken).toContain('small');
    });

    test('never holds an open mouth longer than one beat', () => {
        const { mouths } = speech;
        const spoken = mouths.map((mouth) => (mouth === 'calm' ? null : mouth));
        const held = spoken.filter((mouth, index) => mouth && mouth === spoken[index - 1]);

        expect(held).toEqual([]);
        expect(mouths).not.toContain('smile');
    });

    test('is the same words however they are cut into lines', () => {
        const middle = Math.floor(text.length / 2);
        const lines = [`${heading} `, text.slice(0, middle), text.slice(middle)];

        for (let count = 0; count <= words.length; count += 1) {
            const shares = share_letters(lines, count);
            const said = lines.map((line, index) => line.slice(0, at(shares, index)));

            expect(said.join('')).toBe(words.slice(0, count));
        }
    });
});

describe('his eyes', () => {
    const lids = Array.from({ length: WATCHED / FRAME }, (_, frame) => find_lids(frame * FRAME));

    test('blink about once in four seconds', () => {
        const blinks = lids.filter((now, index) => now === 'shut' && lids[index - 1] !== 'shut');

        expect(blinks.length).toBeGreaterThan(WATCHED / 5);
        expect(blinks.length).toBeLessThan(WATCHED / 3);
        expect(lids.filter((now) => now === 'open').length / lids.length).toBeGreaterThan(0.93);
    });

    test('never close or open at once', () => {
        const jumps = lids.filter((now, index) => {
            const pair = [now, lids[index - 1] ?? now];

            return pair.includes('open') && pair.includes('shut');
        });

        expect(jumps).toEqual([]);
        expect(at(lids, 0)).toBe('open');
    });
});

describe('the narrator', () => {
    function listen(is_still: boolean): ReturnType<typeof visit<ReturnType<typeof use_speech>>> {
        assert(typeof is_still === 'boolean', 'he moves or he does not');

        return visit(() => use_speech(words, ref(is_still)));
    }

    const words = ref('One. Two.');

    test('says all of it when nobody interrupts', () => {
        const { leave, state } = listen(false);
        expect([state.letters.value, state.is_over.value]).toEqual([0, false]);

        for (let frame = 0; frame < 3 / FRAME; frame += 1) state.advance(FRAME);

        expect([state.letters.value, state.is_over.value]).toEqual([9, true]);
        expect(state.finish()).toBe(false);
        leave();
    });

    test('comes to the end at the first click and is over at the second', () => {
        const { leave, state } = listen(false);
        state.advance(0.3);
        expect(state.letters.value).toBeGreaterThan(0);
        expect(state.is_over.value).toBe(false);
        expect(state.finish()).toBe(true);
        expect([state.letters.value, state.mouth.value]).toEqual([9, 'smile']);
        expect(state.finish()).toBe(false);
        leave();
    });

    test('begins again with new words', async () => {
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

    test('has said everything and holds still for a reader who wants no motion', () => {
        const { leave, state } = listen(true);
        state.advance(1000);
        expect([state.letters.value, state.is_over.value]).toEqual([9, true]);
        expect([state.lids.value, state.mouth.value]).toEqual(['open', 'smile']);
        expect(state.finish()).toBe(false);
        leave();
    });
});
