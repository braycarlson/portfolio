import type { Ref } from 'vue';
import { usePreferredReducedMotion, useRafFn } from '@vueuse/core';
import { assert } from '@/assert';
import { ease } from '@/philosophy/engine/easing';
import { is_handheld } from '@/philosophy/engine/renderer';

const CHANGES_HANDHELD_MAX = 12;
const DIFFERENCE_MIN = 0.004;

interface Lamp {
    readonly falls: number;
    readonly is_lit: () => boolean;
    readonly read: () => number;
    readonly rises: number;
    readonly steady: number;
}

export function use_glow(
    element: Readonly<Ref<HTMLElement | null>>,
    { falls, is_lit, read, rises, steady }: Lamp,
): void {
    assert(element !== null, 'the lamp is not on the page');
    assert(typeof is_lit === 'function', 'the lamp has no switch');
    assert(typeof read === 'function', 'the lamp follows nothing');
    assert(Math.min(falls, rises) > 0, 'the lamp never changes');
    assert(steady > 0, 'a steady lamp gives light');

    const motion = usePreferredReducedMotion({ window });
    let glow = 0;

    function follow({ delta }: { delta: number }): void {
        assert(delta >= 0, 'time ran backwards');

        const goal = motion.value === 'reduce' ? steady : read();
        const next = is_lit() ? ease(glow, goal, goal > glow ? rises : falls, delta / 1000) : 0;

        if (Math.abs(next - glow) < DIFFERENCE_MIN) return;

        glow = next;
        element.value?.style.setProperty('--glow', glow.toFixed(3));
    }

    useRafFn(follow, { 'fpsLimit': is_handheld() ? CHANGES_HANDHELD_MAX : null, window });
}
