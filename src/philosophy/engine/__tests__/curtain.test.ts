import { afterEach, describe, expect, test, vi } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';
import { close_browser } from '@/composables/__tests__/browser';
import { PictureCurtain } from '../curtain';
import { create_shared_sources } from '../kit';

const DOWN_SECONDS = 0.4;
const FRAME = 1 / 60;
const FRAMES_MOST = 200;
const STYLES = join(import.meta.dir, '../../styles/base.css');
const UP_SECONDS = 1.1;

interface Fade {
    readonly opacity: readonly [number, number];
}

class FakeCanvas {
    public opacity = 1;

    constructor() {
        Object.assign(this, { 'isConnected': true });
        vi.stubGlobal('getComputedStyle', () => ({ opacity: String(this.opacity) }));
    }

    public animate({ opacity: [, goal] }: Fade, { duration }: { duration: number }): object {
        assert([0, 1].includes(goal), 'the target opacity is not 0 or 1');
        assert(duration === 0, 'the duration of the animation is not 0');

        this.opacity = goal;

        return { cancel, 'playState': 'finished' };
    }
}

function cancel(): void {
    return;
}

function open_curtain(): { canvas: FakeCanvas; curtain: PictureCurtain } {
    const canvas = new FakeCanvas();
    const curtain = new PictureCurtain(canvas as unknown as HTMLCanvasElement);
    assert(canvas.opacity === 0, 'the opacity of the canvas is not 0');

    return { canvas, curtain };
}

function read_colors(text: string, start: string, end: string): string {
    assert(text.includes(start), `the text does not contain ${start}`);
    assert(end.length > 0, 'the end delimiter is empty');

    const [, rest = ''] = text.split(start);
    const [color = ''] = rest.split(end);

    return color.trim();
}

function settle(curtain: PictureCurtain): readonly number[] {
    assert(curtain.light <= 1, 'the light level is greater than 1');

    const lights = [curtain.light];

    for (let frame = 0; frame < FRAMES_MOST; frame += 1) {
        if (!curtain.advance(FRAME)) break;

        lights.push(curtain.light);
    }

    assert(curtain.settled, 'the curtain is not settled after FRAMES_MOST frames');

    return lights;
}

describe('PictureCurtain', () => {
    afterEach(close_browser);

    test('fades the picture in over 1.1 seconds and out over 0.4 seconds', () => {
        const { canvas, curtain } = open_curtain();
        curtain.close(false);
        expect(curtain.settled).toBeTrue();

        curtain.prepare(false);
        curtain.open(false);
        expect([canvas.opacity, curtain.light, curtain.settled]).toEqual([1, 0, false]);

        const up = settle(curtain);
        expect([canvas.opacity, up.at(-1)]).toEqual([1, 1]);
        expect((up.length - 1) * FRAME).toBeCloseTo(UP_SECONDS, 1);
        expect(up.toSorted((one, other) => one - other)).toEqual([...up]);

        curtain.close(false);
        expect(curtain.settled).toBeFalse();

        const down = settle(curtain);
        expect([canvas.opacity, down.at(-1)]).toEqual([1, 0]);
        expect((down.length - 1) * FRAME).toBeCloseTo(DOWN_SECONDS, 1);
        expect(down.toSorted((one, other) => other - one)).toEqual([...down]);
    });

    test('close during a fade in starts from the current light level', () => {
        const { curtain } = open_curtain();
        curtain.prepare(false);
        curtain.open(false);

        for (let frame = 0; frame < 20; frame += 1) curtain.advance(FRAME);

        const { light } = curtain;
        curtain.close(false);
        const [first] = settle(curtain);

        expect(light).toBeWithin(0.1, 0.9);
        expect(first).toBe(light);
    });

    test('opens and closes without a fade if sudden is true', () => {
        const { canvas, curtain } = open_curtain();
        curtain.close(true);
        curtain.prepare(true);
        expect([canvas.opacity, curtain.light]).toEqual([0, 1]);

        curtain.open(true);
        expect([canvas.opacity, curtain.light, curtain.settled]).toEqual([1, 1, true]);
        expect(curtain.advance(FRAME)).toBeFalse();

        curtain.close(true);
        expect([canvas.opacity, curtain.settled]).toEqual([0, true]);

        curtain.prepare(false);
        curtain.open(false);
        expect([canvas.opacity, curtain.light]).toEqual([1, 0]);
    });

    test('the ink color of the shader equals the ink color of the page', () => {
        const { fragment } = create_shared_sources(true).finish;
        const page = read_colors(readFileSync(STYLES, 'utf8'), '--ink: #', ';');
        const picture = read_colors(fragment, 'const vec3 ink = vec3(', ') / 255.0;');

        const parts = picture.split(', ').map((part) => (
            Number(part).toString(16).padStart(2, '0')
        ));

        expect(parts.join('')).toBe(page);
    });
});
