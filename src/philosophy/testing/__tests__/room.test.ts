import { afterEach, describe, expect, test, vi } from 'bun:test';
import { shallowRef, type Ref } from 'vue';
import { assert } from '@/assert';
import { close_browser, visit } from '@/composables/__tests__/browser';
import { use_room } from '../composables/use_room';
import { Typesetter, type Room } from '../typesetter';

const STYLE: Readonly<Record<string, string>> = Object.freeze({
    '--face': 'serif',
    '--face-weight': '400',
    '--high': 'sans-serif',
    '--high-weight': '700',
    '--padding': '10px',
    '--scale': '2',
    '--size': '20px',
});

interface FakeRuler {
    readonly 'isConnected': boolean;
    readonly 'offsetHeight': number;
    'offsetWidth': number;
}

class FakeFonts extends EventTarget {
    public readonly requests: string[] = [];

    public check(font: string): boolean {
        assert(font.includes('px '), 'the font has no size in pixels');

        return false;
    }

    public async load(font: string): Promise<void> {
        assert(font.includes('px '), 'the font has no size in pixels');

        this.requests.push(font);
    }

    public finish(): void {
        this.dispatchEvent(new Event('loadingdone'));
    }
}

function open_page(ruler: FakeRuler): FakeFonts {
    assert(ruler.isConnected, 'the ruler element is not in the document');

    const fonts = new FakeFonts();

    function read_property(name: string): string {
        assert(name.length > 0, 'the property name is empty');

        return ruler.offsetWidth > 0 ? STYLE[name] ?? '' : '';
    }

    vi.stubGlobal('document', { fonts });

    vi.stubGlobal('getComputedStyle', () => ({
        'fontSize': read_property('--size'),
        'getPropertyValue': read_property,
        length: 1,
        'paddingLeft': read_property('--padding'),
    }));

    return fonts;
}

function visit_room(ruler: FakeRuler): ReturnType<typeof visit<Readonly<Ref<Room | null>>>> {
    assert(ruler.isConnected, 'the ruler element is not in the document');

    return visit(() => {
        const element = shallowRef<HTMLElement | null>(null);
        const room = use_room(element, new Typesetter());
        element.value = ruler as unknown as HTMLElement;

        return room;
    });
}

describe('use_room', () => {
    afterEach(close_browser);

    test('keeps the last room while the ruler has no width', async () => {
        const ruler = { 'isConnected': true, 'offsetHeight': 20, 'offsetWidth': 480 };
        const fonts = open_page(ruler);
        const { leave, state } = visit_room(ruler);
        await Bun.sleep(0);
        expect(state.value?.width).toBe(480);

        ruler.offsetWidth = 0;
        fonts.finish();
        expect(state.value?.width).toBe(480);

        ruler.offsetWidth = 640;
        fonts.finish();
        expect(state.value?.width).toBe(640);
        leave();
    });

    test('requests the fonts only if the ruler has a width', async () => {
        const counts: number[] = [];

        for (const width of [0, 480]) {
            const ruler = { 'isConnected': true, 'offsetHeight': 20, 'offsetWidth': width };
            const fonts = open_page(ruler);
            const { leave } = visit_room(ruler);
            await Bun.sleep(0);
            leave();
            counts.push(fonts.requests.length);
        }

        expect(counts).toEqual([0, 2]);
    });
});
