import { onMounted, shallowRef, type Ref } from 'vue';
import { useEventListener, useResizeObserver } from '@vueuse/core';
import { assert } from '@/assert';
import type { Face, Room, Typesetter } from '../typesetter';

const PATIENCE_MS = 1500;

function has_fonts(fonts: readonly string[]): boolean {
    assert(fonts.length > 0, 'the words have no font');

    return fonts.every((font) => document.fonts.check(font));
}

function list_fonts(ruler: HTMLElement): readonly string[] {
    assert(ruler.isConnected, 'the ruler is not on the page');

    const { heading, size, text } = read_room(ruler);
    const fonts = [heading, text].map(({ family, weight }) => `${weight} ${size}px ${family}`);
    assert(fonts.every((font) => font.includes('px ')), 'a font has no size');

    return fonts;
}

function read_face(style: CSSStyleDeclaration, name: string): Face {
    assert(name.startsWith('--'), 'the page has no such font');
    assert(style.length > 0, 'the ruler has no style');

    const family = style.getPropertyValue(name);
    const weight = style.getPropertyValue(`${name}-weight`);
    assert(family.length > 0, 'the font has no name');

    return { family, weight };
}

function read_room(ruler: HTMLElement): Room {
    assert(ruler.isConnected, 'the ruler is not on the page');

    const style = getComputedStyle(ruler);
    const scale = Number(style.getPropertyValue('--scale'));
    const size = Math.round(Number.parseFloat(style.fontSize));
    assert(scale > 0, 'the heading has no size');
    assert(size > 0, 'the text has no size');

    return {
        corner: [Number.parseFloat(style.paddingLeft), ruler.offsetHeight],
        heading: { ...read_face(style, '--high'), scale },
        size,
        text: read_face(style, '--face'),
        width: ruler.offsetWidth,
    };
}

function wait(milliseconds: number): Promise<void> {
    assert(milliseconds > 0, 'there is nothing to wait for');

    return new Promise((done) => { setTimeout(done, milliseconds); });
}

export function use_room(
    ruler: Readonly<Ref<HTMLElement | null>>,
    typesetter: Typesetter,
): Readonly<Ref<Room | null>> {
    assert(ruler.value === null, 'the room is measured before it exists');
    assert(typesetter !== null, 'nobody sets the words');

    const room = shallowRef<Room | null>(null);
    let fonts: readonly string[] = [];
    let is_exact = false;
    let is_ready = false;

    function measure(): void {
        if (!is_ready) return;
        if (!ruler.value) return;

        room.value = read_room(ruler.value);
    }

    onMounted(async () => {
        assert(ruler.value !== null, 'there is no room for words');

        fonts = list_fonts(ruler.value);
        const loaded = Promise.allSettled(fonts.map((font) => document.fonts.load(font)));
        await Promise.race([loaded, wait(PATIENCE_MS)]);
        is_exact = has_fonts(fonts);
        is_ready = true;
        measure();
    });

    useEventListener(document.fonts, 'loadingdone', () => {
        if (!is_ready) return;
        if (is_exact) return;

        is_exact = has_fonts(fonts);
        typesetter.forget_fonts();
        measure();
    });

    useResizeObserver(ruler, measure);

    return room;
}
