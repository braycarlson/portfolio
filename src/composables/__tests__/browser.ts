import { mock, spyOn, vi } from 'bun:test';
import { createRenderer } from 'vue';
import { assert } from '@/assert';

type Measure = (font: string, text: string) => number;

export const DEVICES = Object.freeze({
    computer: Object.freeze(['(hover: hover)', '(pointer: fine)']),
    computer_bare: Object.freeze(['(hover: none)', '(pointer: none)']),
    phone: Object.freeze(['(hover: none)', '(pointer: coarse)']),
    phone_hovering: Object.freeze(['(hover: hover)', '(pointer: coarse)']),
    tablet_pen: Object.freeze(['(hover: none)', '(pointer: fine)']),
});

interface Browser {
    readonly requests: readonly string[];
    readonly storage: FakeStorage;
    readonly tab: FakeTab;
}

interface Leaf {
    parent: Leaf | null;
}

const { createApp } = createRenderer<Leaf, Leaf>({
    createComment: create_leaf,
    createElement: create_leaf,
    createText: create_leaf,
    insert,
    'nextSibling': find_nothing,
    parentNode: find_parent,
    patchProp: find_nothing,
    remove,
    setElementText: find_nothing,
    setText: find_nothing,
});

class FakeContext {
    public font = '';
    private readonly measure: Measure;

    constructor(measure: Measure) {
        assert(typeof measure === 'function', 'the measure callback is not a function');

        this.measure = measure;
    }

    public measureText(text: string): { width: number } {
        assert(text.length > 0, 'the text is empty');
        assert(this.font.length > 0, 'the font is empty');

        return { width: this.measure(this.font, text) };
    }
}

export class FakeStorage {
    private readonly entries = new Map<string, string>();

    public getItem(key: string): string | null {
        assert(key.length > 0, 'the key is empty');

        return this.entries.get(key) ?? null;
    }

    public removeItem(key: string): void {
        assert(key.length > 0, 'the key is empty');

        this.entries.delete(key);
    }

    public setItem(key: string, value: string): void {
        assert(key.length > 0, 'the key is empty');
        assert(typeof value === 'string', 'the value is not a string');

        this.entries.set(key, value);
    }
}

export class FakeTab extends EventTarget {
    public hidden = false;

    public hide(): void {
        this.hidden = true;
        this.dispatchEvent(new Event('visibilitychange'));
    }

    public show(): void {
        this.hidden = false;
        this.dispatchEvent(new Event('visibilitychange'));
    }
}

function create_leaf(): Leaf {
    return { parent: null };
}

function find_nothing(): null {
    return null;
}

function find_parent(leaf: Leaf): Leaf | null {
    assert(leaf !== null, 'the leaf is null');

    return leaf.parent;
}

function insert(leaf: Leaf, parent: Leaf): void {
    assert(leaf !== parent, 'the leaf and the parent are the same');

    leaf.parent = parent;
}

function remove(leaf: Leaf): void {
    assert(leaf.parent !== null, 'the leaf has no parent');

    leaf.parent = null;
}

export function answer_media(query: string, media: readonly string[]): boolean {
    assert(query.startsWith('('), 'the query does not start with a parenthesis');
    assert(media.length > 0, 'the list of media features is empty');

    return query.split(', ').some((part) => (
        part.split(' and ').every((feature) => media.includes(feature))
    ));
}

export function close_browser(): void {
    mock.restore();
    vi.unstubAllGlobals();
    vi.useRealTimers();
}

export function open_browser(answers: readonly Response[]): Browser {
    assert(Array.isArray(answers), 'open_browser requires a list of answers');

    const requests: string[] = [];
    const storage = new FakeStorage();
    const tab = new FakeTab();

    async function answer(address: string): Promise<Response> {
        assert(address.length > 0, 'the address is empty');

        const response = answers[requests.length];
        requests.push(address);
        assert(response !== undefined, `there was an unexpected request to ${address}`);

        return response;
    }

    spyOn(globalThis, 'fetch').mockImplementation(answer as unknown as typeof fetch);
    vi.stubGlobal('document', tab);
    vi.stubGlobal('localStorage', storage);

    return { requests, storage, tab };
}

export function open_canvas(measure: Measure): void {
    assert(typeof measure === 'function', 'the measure callback is not a function');

    class FakeCanvas {
        public getContext(): FakeContext {
            return new FakeContext(measure);
        }
    }

    vi.stubGlobal('OffscreenCanvas', FakeCanvas);
}

export function visit<T>(use: () => T): { leave: () => void; state: T } {
    assert(typeof use === 'function', 'visit requires a composable');

    const states: T[] = [];

    const app = createApp({
        setup(): void {
            states.push(use());
        },
        render: find_nothing,
    });

    function leave(): void {
        app.unmount();
    }

    app.mount(create_leaf());

    const state = states[0];
    assert(state !== undefined, 'the composable returned no state');

    return { leave, state };
}
