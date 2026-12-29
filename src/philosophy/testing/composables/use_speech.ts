import { computed, shallowRef, watch, type ComputedRef, type Ref } from 'vue';
import { assert } from '@/assert';
import {
    count_letters,
    find_lids,
    find_mouth,
    plan_speech,
    type Lids,
    type Mouth,
} from '../speech';

const LEAD = 0.25;

export interface Talk {
    readonly advance: (elapsed: number) => void;
    readonly finish: () => boolean;
    readonly is_over: ComputedRef<boolean>;
    readonly letters: ComputedRef<number>;
    readonly lids: ComputedRef<Lids>;
    readonly mouth: ComputedRef<Mouth>;
}

export function use_speech(
    words: Readonly<Ref<string>>,
    is_still: Readonly<Ref<boolean>>,
): Talk {
    assert(words.value.length > 0, 'the text of the speech is empty');
    assert(typeof is_still.value === 'boolean', 'the still flag is not a boolean');

    const speech = computed(() => plan_speech(words.value));
    const clock = shallowRef(-LEAD);
    const time = shallowRef(0);
    const said = computed(() => (is_still.value ? speech.value.end : clock.value));
    const is_over = computed(() => said.value >= speech.value.end);

    function advance(elapsed: number): void {
        assert(elapsed >= 0, 'the elapsed time is negative');

        if (is_still.value) return;

        clock.value = Math.min(speech.value.end, clock.value + elapsed);
        time.value += elapsed;
    }

    function finish(): boolean {
        const was_over = is_over.value;
        clock.value = speech.value.end;
        assert(is_over.value, 'the speech is not over');

        return !was_over;
    }

    watch(words, () => { clock.value = -LEAD; });

    return {
        advance,
        finish,
        is_over,
        letters: computed(() => count_letters(speech.value, said.value)),
        lids: computed(() => (is_still.value ? 'open' : find_lids(time.value))),
        mouth: computed(() => find_mouth(speech.value, said.value)),
    };
}
