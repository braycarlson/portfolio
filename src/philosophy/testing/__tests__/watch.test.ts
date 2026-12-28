import { afterAll, beforeAll, describe, expect, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { close_browser } from '@/composables/__tests__/browser';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { Loader } from '../engine/loader';
import type { Moment } from '../engine/moment';
import { find_need, list_files, name_strip, type Need } from '../engine/strips';
import { Watch, type Cover, type Now, type Order } from '../engine/watch';
import { SCENES } from './all';
import { draw_image, open_graphics, type FakeDevice } from './graphics';

const FRAME = 16;
const FRAMES_MOST = 2000;
const SIZE = Object.freeze({ height: 900, width: 1600 });

const FIRST = at(PAGES, 0).id;
const SECOND = at(PAGES, 1).id;

interface Visit {
    readonly broken: Set<string>;
    readonly device: FakeDevice;
    readonly read: string[];
    readonly watch: Watch;
}

function create_order(id: string, need: Need = find_need(id), step = 0): Order {
    assert(id.length > 0, 'a scene has a name');
    assert(need.strips.length > 0, 'a scene shows somebody');

    const scene = SCENES[id];
    assert(scene !== undefined, `there is no scene called ${id}`);
    assert(step < scene.stills.length, 'the scene has fewer steps');

    return { cover: find_cover, need, scene: Promise.resolve(scene), step };
}

function find_cover(): Cover {
    return { left: 0, low: 0 };
}

async function visit(lost: readonly string[], still = false): Promise<Visit> {
    assert(new Set(lost).size === lost.length, 'a picture is lost twice');
    assert(typeof still === 'boolean', 'the pictures move or they do not');

    const broken = new Set(lost);
    const read: string[] = [];
    const { canvas, device } = open_graphics(SIZE);

    const loader = new Loader(async (name) => {
        read.push(name);

        if (broken.has(name)) throw new Error(`${name} did not load`);

        return draw_image(name);
    });

    const need = find_need(FIRST);
    loader.request(list_files(need));
    const watch = await Watch.open(canvas, { loader, need, still });
    assert(watch !== null, 'the watch did not open');

    return { broken, device, read, watch };
}

async function wait_for(is_done: () => boolean): Promise<void> {
    assert(typeof is_done === 'function', 'nobody knows what to wait for');

    for (let frame = 0; frame < FRAMES_MOST; frame += 1) {
        if (is_done()) break;

        await Bun.sleep(1);
    }

    assert(is_done(), 'it never happened');
}

beforeAll(() => {
    let now = 0;

    vi.stubGlobal('devicePixelRatio', 1);
    vi.stubGlobal('document', { hidden: false });

    vi.stubGlobal('requestAnimationFrame', (run: (time: number) => void) => {
        setTimeout(() => {
            now += FRAME;
            run(now);
        });

        return 1;
    });
});

afterAll(close_browser);

describe('the watch', () => {
    test('shows the first scene, then plays it', async () => {
        const { device, read, watch } = await visit([]);
        await watch.show(create_order(FIRST));
        expect(device.pictures).toBeGreaterThan(0);

        const before = device.pictures;
        const playing = watch.play();
        await wait_for(() => device.pictures > before + 20);
        watch.dispose();
        await playing;
        expect(read.toSorted()).toEqual([...list_files(find_need(FIRST))].sort());
    });

    test.each([
        ['a drawing', name_strip(at(find_need(FIRST).strips, 0)).color],
        ['the ground', `${find_need(FIRST).area}-ground`],
    ])('says so when %s does not come, and shows the next scene', async (_, lost) => {
        const { broken, device, watch } = await visit([lost]);
        const before = device.pictures;
        const failure = await watch.show(create_order(FIRST)).catch((error: Error) => error);
        expect(String(failure)).toContain(`${lost} did not load`);

        const playing = watch.play();
        await Bun.sleep(5);
        expect(device.pictures).toBe(before);

        broken.clear();
        await watch.show(create_order(SECOND));
        await wait_for(() => device.pictures > before + 20);
        watch.dispose();
        await playing;
    });

    test('keeps up with a reader who does not wait for the first picture', async () => {
        const { device, watch } = await visit([]);
        const first = watch.show(create_order(FIRST));
        const second = watch.show(create_order(SECOND));
        const playing = watch.play();
        await Promise.all([first, second]);
        await wait_for(() => device.pictures > 20);
        watch.dispose();
        await playing;
    });

    test('shows one dark picture before it sets up another place', async () => {
        const { device, watch } = await visit([]);
        await watch.show(create_order(FIRST));
        const playing = watch.play();
        await wait_for(() => device.shuts.at(-1) === 0);

        const order = create_order(SECOND);
        const scene = await order.scene;
        const seen: number[] = [];

        function read(now: Now): Moment {
            assert(now.clock >= 0, 'the step has not begun');

            seen.push(at(device.shuts, device.shuts.length - 1));

            return scene.read(now);
        }

        await watch.show({ ...order, scene: Promise.resolve({ ...scene, read }) });
        await wait_for(() => seen.length > 1);
        watch.dispose();
        await playing;
        expect(at(seen, 0)).toBe(1);
        expect(device.shuts.filter((shut) => shut > 0 && shut < 1).length).toBeGreaterThan(10);
    });

    test('loads a drawing that nobody announced', async () => {
        const { area, strips } = find_need(SECOND);
        const { read, watch } = await visit([]);
        const held = new Set(find_need(FIRST).strips);
        const missing = strips.filter((strip) => !held.has(strip));
        const short = { area, strips: strips.filter((strip) => held.has(strip)) };
        expect(missing.length).toBeGreaterThan(0);

        await watch.show(create_order(FIRST));
        const playing = watch.play();
        await watch.show(create_order(SECOND, short));
        await wait_for(() => missing.some((strip) => read.includes(name_strip(strip).color)));
        watch.dispose();
        await playing;
    });

    test('survives the loss of its context', async () => {
        const { device, watch } = await visit([]);
        await watch.show(create_order(FIRST));
        const playing = watch.play();
        await wait_for(() => device.pictures > 10);
        device.lose();
        const last = device.pictures;
        await Bun.sleep(5);
        expect(device.pictures).toBe(last);
        watch.dispose();
        await playing;
    });

    test('draws one picture for each step when nothing may move', async () => {
        const { device, watch } = await visit([], true);
        expect(device.pictures).toBe(0);

        await watch.show(create_order(SECOND));
        expect(device.pictures).toBe(1);

        await watch.show(create_order(SECOND, find_need(SECOND), 1));
        expect(device.pictures).toBe(2);
        await watch.play();
        expect(device.pictures).toBe(2);
        watch.dispose();
    });
});
