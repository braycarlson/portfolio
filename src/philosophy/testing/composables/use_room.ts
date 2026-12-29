import { onMounted, shallowRef, type Ref } from 'vue';
import { useEventListener, useResizeObserver } from '@vueuse/core';
import { assert } from '@/assert';
import type { Face, Room, Typesetter } from '../typesetter';

const PATIENCE_MS = 1500;

function has_fonts(fonts: readonly string[]): boolean {
    assert(fonts.length > 0, 'the list of fonts is empty');

    return fonts.every((font) => document.fonts.check(font));
}

function list_fonts(ruler: HTMLElement): readonly string[] {
    assert(ruler.isConnected, 'the ruler element is not in the document');

    const { heading, size, text } = read_room(ruler);
    const fonts = [heading, text].map(({ family, weight }) => `${weight} ${size}px ${family}`);
    assert(fonts.every((font) => font.includes('px ')), 'a font has no size in pixels');

    return fonts;
}

function read_face(style: CSSStyleDeclaration, name: string): Face {
    assert(name.startsWith('--'), 'the name is not a CSS custom property name');
    assert(style.length > 0, 'the computed style of the ruler element is empty');

    const family = style.getPropertyValue(name);
    const weight = style.getPropertyValue(`${name}-weight`);
    assert(family.length > 0, 'the font family is empty');

    return { family, weight };
}

function read_room(ruler: HTMLElement): Room {
    assert(ruler.isConnected, 'the ruler element is not in the document');

    const style = getComputedStyle(ruler);
    const scale = Number(style.getPropertyValue('--scale'));
    const size = Math.round(Number.parseFloat(style.fontSize));
    assert(scale > 0, 'the scale of the heading is not positive');
    assert(size > 0, 'the font size is not positive');

    return {
        corner: [Number.parseFloat(style.paddingLeft), ruler.offsetHeight],
        heading: { ...read_face(style, '--high'), scale },
        size,
        text: read_face(style, '--face'),
        width: ruler.offsetWidth,
    };
}

function wait(milliseconds: number): Promise<void> {
    assert(milliseconds > 0, 'the wait time is not positive');

    return new Promise((done) => { setTimeout(done, milliseconds); });
}

export function use_room(
    ruler: Readonly<Ref<HTMLElement | null>>,
    typesetter: Typesetter,
): Readonly<Ref<Room | null>> {
    assert(ruler.value === null, 'the ruler element is already mounted');
    assert(typesetter !== null, 'the typesetter is null');

    const room = shallowRef<Room | null>(null);
    let fonts: readonly string[] = [];
    let is_exact = false;
    let is_ready = false;

    async function load_fonts(): Promise<void> {
        if (fonts.length > 0) return;
        if (!ruler.value) return;
        if (ruler.value.offsetWidth === 0) return;

        fonts = list_fonts(ruler.value);
        const loaded = Promise.allSettled(fonts.map((font) => document.fonts.load(font)));
        await Promise.race([loaded, wait(PATIENCE_MS)]);
        is_exact = has_fonts(fonts);
        is_ready = true;
        measure();
    }

    function measure(): void {
        if (!is_ready) return;
        if (!ruler.value) return;
        if (ruler.value.offsetWidth === 0) return;

        room.value = read_room(ruler.value);
    }

    onMounted(async () => {
        assert(ruler.value !== null, 'the ruler element is null');

        await load_fonts();
    });

    useEventListener(document.fonts, 'loadingdone', () => {
        if (!is_ready) return;
        if (is_exact) return;

        is_exact = has_fonts(fonts);
        typesetter.forget_fonts();
        measure();
    });

    useResizeObserver(ruler, () => {
        if (is_ready) measure();
        else void load_fonts();
    });

    return room;
}
