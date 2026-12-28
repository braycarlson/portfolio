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
        assert(kind === 'webgl2', 'the pictures are drawn by the graphics chip');
        assert(typeof keeps === 'boolean', 'a picture stays or it goes');

        this.keeps = keeps;

        return null;
    }
}

async function open_club(canvas: HTMLCanvasElement, still: boolean): Promise<Night | null> {
    assert(canvas.isConnected, 'the canvas is not on the page');
    assert(typeof still === 'boolean', 'the pictures move or they do not');

    return Night.open(canvas, still, FIRST);
}

async function open_hunt(canvas: HTMLCanvasElement, still: boolean): Promise<Watch | null> {
    assert(canvas.isConnected, 'the canvas is not on the page');
    assert(typeof still === 'boolean', 'the pictures move or they do not');

    const loader = new Loader(() => Promise.reject(new Error('nothing is loaded')));

    return Watch.open(canvas, { loader, need: find_need(FIRST), still });
}

function open_stones(canvas: HTMLCanvasElement): Stage | null {
    assert(canvas.isConnected, 'the canvas is not on the page');

    return Stage.open({ canvas } as StageOptions);
}

async function show_twice(name: string, still: boolean): Promise<FakeScreen> {
    assert(name in PAGES, `there is no page called ${name}`);
    assert(typeof still === 'boolean', 'the pictures move or they do not');

    const screen = new FakeScreen();
    const opened = await PAGES[name]?.(screen.canvas, still);
    assert(opened === null, 'there is no graphics chip to open');

    screen.draw();
    screen.present();
    assert(screen.shows, 'a new picture is always shown');

    screen.present();

    return screen;
}

describe('a browser that shows the same picture twice', () => {
    test.each(NAMES)('still has the picture of %s when nothing may move', async (name) => {
        const screen = await show_twice(name, true);
        expect(screen.shows).toBe(true);
    });

    test('still has a picture that can be paused at any time', async () => {
        const screen = await show_twice(PAUSED, false);
        expect(screen.shows).toBe(true);
    });

    test.each(MOVING)('waits for the next picture of %s while it moves', async (name) => {
        const screen = await show_twice(name, false);
        expect(screen.shows).toBe(false);
    });
});
