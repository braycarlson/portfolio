import { afterEach, describe, expect, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { answer_media, close_browser, DEVICES } from '@/composables/__tests__/browser';
import { is_handheld, type Renderer, read_renderer } from '../renderer';

const NAME_HIDDEN = 'WebKit WebGL';
const RENDERER = 0x1f01;
const RENDERER_UNMASKED = 0x9246;

const RENDERERS = Object.freeze([
    ['Adreno (TM) 540, or similar', 'mobile'],
    ['ANGLE (ARM, Mali-G78, OpenGL ES 3.2 v1.r32p1)', 'mobile'],
    ['ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL 4.6)', 'neither'],
    ['ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)', 'software'],
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 Direct3D11 vs_5_0 ps_5_0, D3D11)', 'neither'],
    ['ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2 V@0615.80)', 'mobile'],
    ['ANGLE (Samsung Electronics Co., Ltd., ANGLE (Samsung Xclipse 940) on Vulkan)', 'mobile'],
    ['Apple GPU', 'neither'],
    ['Google SwiftShader', 'software'],
    ['llvmpipe (LLVM 21.1.8, 256 bits)', 'software'],
    ['PowerVR Rogue GE8320', 'mobile'],
    ['Radeon R9 200 Series, or similar', 'neither'],
] as const);

class FakeBrowser {
    public asked = 0;

    private readonly hidden: string | null;
    private readonly shown: string;

    constructor(shown: string, hidden: string | null) {
        assert(shown.length > 0, 'the browser shows some name');
        assert(hidden !== '', 'the hidden name is not empty');

        this.hidden = hidden;
        this.shown = shown;
    }

    public find_extension(name: string): object | null {
        assert(name === 'WEBGL_debug_renderer_info', 'nobody needs this extension');

        this.asked += 1;

        return this.hidden ? { 'UNMASKED_RENDERER_WEBGL': RENDERER_UNMASKED } : null;
    }

    public open(): WebGL2RenderingContext {
        return {
            'RENDERER': RENDERER,
            'getExtension': this.find_extension.bind(this),
            'getParameter': this.read.bind(this),
        } as unknown as WebGL2RenderingContext;
    }

    public read(what: number): string {
        assert([RENDERER, RENDERER_UNMASKED].includes(what), 'nobody needs this number');

        if (what === RENDERER) return this.shown;

        assert(this.hidden !== null, 'the browser keeps this name to itself');

        return this.hidden;
    }
}

function describe_kind(kind: string): Renderer {
    assert(['mobile', 'neither', 'software'].includes(kind), 'there is no such kind of chip');

    return { mobile: kind === 'mobile', software: kind === 'software' };
}

describe('a device', () => {
    afterEach(close_browser);

    test.each([
        ['computer', false],
        ['computer_bare', false],
        ['phone', true],
        ['phone_hovering', true],
        ['tablet_pen', true],
    ] as const)('that is a %s is held in a hand: %p', (name, held) => {
        vi.stubGlobal('matchMedia', (query: string) => ({
            matches: answer_media(query, DEVICES[name]),
        }));

        expect(is_handheld()).toBe(held);
    });
});

describe('the name of a graphics chip', () => {
    test.each(RENDERERS)('tells what "%s" is', (name, kind) => {
        const browser = new FakeBrowser(name, null);

        expect(read_renderer(browser.open())).toEqual(describe_kind(kind));
        expect(browser.asked).toBe(0);
    });

    test.each(RENDERERS)('tells what "%s" is where the browser hides it', (name, kind) => {
        const browser = new FakeBrowser(NAME_HIDDEN, name);

        expect(read_renderer(browser.open())).toEqual(describe_kind(kind));
        expect(browser.asked).toBe(1);
    });

    test('can stay a secret', () => {
        const browser = new FakeBrowser(NAME_HIDDEN, null);

        expect(read_renderer(browser.open())).toEqual(describe_kind('neither'));
    });
});
