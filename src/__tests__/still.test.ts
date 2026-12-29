import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Stage, type StageOptions } from '@/philosophy/engine/stage';
import { Loader } from '@/philosophy/testing/engine/loader';
import { find_need } from '@/philosophy/testing/engine/strips';
import { Watch } from '@/philosophy/testing/engine/watch';
import { Night } from '@/philosophy/tigerstyle/engine/night';

const FIRST = 'start';
const MOVING = Object.freeze(['testing', 'tigerstyle']);
const PAUSED = 'power-of-ten';

type Open = (canvas: HTMLCanvasElement, still: boolean) => unknown;

const PAGES: Readonly<Record<string, Open>> = Object.freeze({
    'power-of-ten': open_stones,
    'testing': open_hunt,
    'tigerstyle': open_club,
});

const NAMES = Object.freeze(Object.keys(PAGES));

class FakeScreen {
    public readonly canvas: HTMLCanvasElement;
    public shows = false;
    private holds = false;
    private keeps = false;

    constructor() {
        const canvas = { 'getContext': this.open.bind(this), 'isConnected': true };
        this.canvas = canvas as unknown as HTMLCanvasElement;
    }

    public draw(): void {
        this.holds = true;
    }

    public present(): void {
        this.shows = this.holds;
        this.holds = this.keeps ? this.holds : false;
    }

    private open(
        kind: string,
        { 'preserveDrawingBuffer': keeps = false }: WebGLContextAttributes,
    ): null {
        assert(kind === 'webgl2', 'the context type is not webgl2');
        assert(typeof keeps === 'boolean', 'the preserveDrawingBuffer flag is not a boolean');

        this.keeps = keeps;

        return null;
    }
}

async function open_club(canvas: HTMLCanvasElement, still: boolean): Promise<Night | null> {
    assert(canvas.isConnected, 'the canvas is not in the document');
    assert(typeof still === 'boolean', 'the still flag is not a boolean');

    return Night.open(canvas, still, FIRST);
}

async function open_hunt(canvas: HTMLCanvasElement, still: boolean): Promise<Watch | null> {
    assert(canvas.isConnected, 'the canvas is not in the document');
    assert(typeof still === 'boolean', 'the still flag is not a boolean');

    const loader = new Loader(() => Promise.reject(new Error('the loader is disabled')));

    return Watch.open(canvas, { loader, need: find_need(FIRST), still });
}

function open_stones(canvas: HTMLCanvasElement): Stage | null {
    assert(canvas.isConnected, 'the canvas is not in the document');

    return Stage.open({ canvas } as StageOptions);
}

async function show_twice(name: string, still: boolean): Promise<FakeScreen> {
    assert(name in PAGES, `the page ${name} does not exist`);
    assert(typeof still === 'boolean', 'the still flag is not a boolean');

    const screen = new FakeScreen();
    const opened = await PAGES[name]?.(screen.canvas, still);
    assert(opened === null, 'the page opened without a WebGL context');

    screen.draw();
    screen.present();
    assert(screen.shows, 'the first picture is not shown');

    screen.present();

    return screen;
}

describe('a frame that is presented twice', () => {
    test.each(NAMES)('the picture of %s is still shown with reduced motion', async (name) => {
        const screen = await show_twice(name, true);
        expect(screen.shows).toBe(true);
    });

    test('the picture of a page that can be paused is still shown', async () => {
        const screen = await show_twice(PAUSED, false);
        expect(screen.shows).toBe(true);
    });

    test.each(MOVING)('the picture of %s is not preserved while it moves', async (name) => {
        const screen = await show_twice(name, false);
        expect(screen.shows).toBe(false);
    });
});
