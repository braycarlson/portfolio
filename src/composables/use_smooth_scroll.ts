import { onUnmounted } from 'vue';
import { assert } from '@/utils/assert';

const FRAMES_MAX = 10_000;

export function use_smooth_scroll(duration_ms = 1200): {
    scroll_to: (target: HTMLElement) => void;
} {
    assert(
        duration_ms > 0,
        `use_smooth_scroll requires a positive duration, received: ${duration_ms}`,
    );

    let frame_id = 0;

    function scroll_to(target: HTMLElement): void {
        assert(target !== null, 'scroll_to received a null target');

        cancelAnimationFrame(frame_id);

        const start = window.scrollY;
        const end = target.getBoundingClientRect().top + start;
        const distance = end - start;
        const begin = performance.now();
        let frame_count = 0;

        function step(now: number): void {
            assert(now >= 0, 'step received a negative time');

            frame_count++;

            if (frame_count > FRAMES_MAX) {
                window.scrollTo({ top: end, behavior: 'instant' });
                return;
            }

            const elapsed = now - begin;
            const progress = Math.min(elapsed / duration_ms, 1);
            const eased = 1 - Math.pow(1 - progress, 4);

            window.scrollTo({ top: start + distance * eased, behavior: 'instant' });

            if (progress < 1) {
                frame_id = requestAnimationFrame(step);
            }
        }

        frame_id = requestAnimationFrame(step);
    }

    onUnmounted(() => {
        cancelAnimationFrame(frame_id);
    });

    return { scroll_to };
}
