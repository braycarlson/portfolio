import { useEventListener, useResizeObserver } from '@vueuse/core';
import { assert } from '@/assert';
import type { Ref } from 'vue';
import type { Box, Layout } from '@/philosophy/engine/framing';

type Part = HTMLElement | { readonly $el: HTMLElement } | null;

export interface LayoutParts {
    readonly bar: Readonly<Ref<Part>>;
    readonly controls: Readonly<Ref<Part>>;
    readonly header: Readonly<Ref<Part>>;
    readonly script: Readonly<Ref<Part>>;
}

function find_box(part: Readonly<Ref<Part>>): Box {
    assert(part.value !== null, 'a part of the page is missing');

    const box = find_element(part)?.getBoundingClientRect();
    assert(box !== undefined, 'a part of the page has no element');

    return box;
}

function find_element({ value }: Readonly<Ref<Part>>): HTMLElement | null {
    assert(value !== undefined, 'a part of the page is undefined');

    return value && '$el' in value ? value.$el : value;
}

function find_text(part: Readonly<Ref<Part>>): Box {
    assert(part.value !== null, 'a part of the page is missing');

    const range = document.createRange();

    const boxes = Array.from(find_element(part)?.children ?? [], (child) => {
        range.selectNodeContents(child);

        return range.getBoundingClientRect();
    });

    assert(boxes.length > 0, 'a part of the page has no children');

    return {
        bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
        left: Math.min(...boxes.map(({ left }) => left)),
        right: Math.max(...boxes.map(({ right }) => right)),
        top: Math.min(...boxes.map(({ top }) => top)),
    };
}

function measure({ bar, controls, header, script }: LayoutParts): Layout {
    assert(controls !== header, 'the controls and the header are the same part');
    assert(bar !== script, 'the bar and the script are the same part');

    return {
        bar_bottom: find_element(bar)?.getBoundingClientRect().bottom ?? 0,
        controls_top: find_element(controls)?.getBoundingClientRect().top ?? innerHeight,
        header: find_text(header),
        height: Math.max(1, innerHeight),
        script: find_box(script),
        width: Math.max(1, innerWidth),
    };
}

export function use_layout(parts: LayoutParts): () => Layout {
    assert(Object.values(parts).length === 4, 'the number of page parts is not 4');

    let layout: Layout | null = null;

    function find_elements(): (HTMLElement | null)[] {
        const elements = Object.values(parts).map(find_element);
        assert(elements.length === 4, 'the number of page parts is not 4');

        return elements;
    }

    function find_layout(): Layout {
        layout ??= measure(parts);
        assert(layout.width > 0, 'the page width is not positive');

        return layout;
    }

    function forget(): void {
        layout = null;
    }

    useEventListener('resize', forget);
    useResizeObserver(find_elements, forget);

    return find_layout;
}
