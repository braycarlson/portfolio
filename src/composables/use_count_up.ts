import { isRef, onMounted, onUnmounted, ref, watch, type Ref } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { assert } from '@/utils/assert';

const FRAMES_MAX = 10_000;

export function use_count_up(
    target: Ref<number>,
    duration_ms: number,
    trigger: Ref<boolean>,
): Ref<number> {
    assert(isRef(target), 'use_count_up requires a ref as its target');
    assert(duration_ms > 0, `use_count_up requires a positive duration, received: ${duration_ms}`);
    assert(isRef(trigger), 'use_count_up requires a ref as its trigger');

    const current = ref(0);
    const reduced_motion = useMediaQuery('(prefers-reduced-motion: reduce)');
    let frame_id = 0;

    function animate(to: number): void {
        assert(to >= 0, `animate received a negative target: ${to}`);

        if (reduced_motion.value) {
            current.value = to;
            return;
        }

        cancelAnimationFrame(frame_id);

        const from = current.value;
        const start = performance.now();
        let frame_count = 0;

        function step(now: number): void {
            assert(now >= 0, 'step received a negative time');

            frame_count++;

            if (frame_count > FRAMES_MAX) {
                current.value = to;
                return;
            }

            const elapsed = now - start;
            const progress = Math.min(elapsed / duration_ms, 1);
            const eased = 1 - Math.pow(1 - progress, 4);
            current.value = Math.round(from + (to - from) * eased);

            if (progress < 1) {
                frame_id = requestAnimationFrame(step);
            }
        }

        frame_id = requestAnimationFrame(step);
    }

    watch(trigger, (is_ready) => {
        if (is_ready) animate(target.value);
    });

    watch(target, (to) => {
        if (trigger.value) animate(to);
    });

    onMounted(() => {
        if (trigger.value) animate(target.value);
    });

    onUnmounted(() => {
        cancelAnimationFrame(frame_id);
    });

    return current;
}
