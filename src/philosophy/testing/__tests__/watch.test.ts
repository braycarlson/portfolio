import { afterAll, afterEach, beforeAll, describe, expect, spyOn, test, vi } from 'bun:test';
import { assert } from '@/assert';
import { close_browser } from '@/composables/__tests__/browser';
import { Pace } from '@/philosophy/engine/pace';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from '../content';
import { Loader } from '../engine/loader';
import type { Moment } from '../engine/moment';
import { Queue } from '../engine/queue';
import { find_need, list_files, name_strip, type Need } from '../engine/strips';
import { Watch, type Cover, type Now, type Order } from '../engine/watch';
import { SCENES } from './all';
import { draw_image, open_graphics, type FakeDevice } from './graphics';

const CHIP = 'a chip that draws nothing';
const FRAME = 16;
const FRAMES_LATE = 5;
const FRAMES_MOST = 2000;
const REFRESH_FAST = 8;
const REFRESH_LATE = 40;
const REFRESHES = 80;
const SIZE = Object.freeze({ height: 900, width: 1600 });
const SOFTWARE_SHARE = 0.45;

const FIRST = at(PAGES, 0).id;
const SECOND = at(PAGES, 1).id;

interface Screen {
    handheld: boolean;
    late: number;
    refresh: number;
    refreshes: number;
}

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

async function visit(lost: readonly string[], still = false, chip = CHIP): Promise<Visit> {
    assert(new Set(lost).size === lost.length, 'a picture is lost twice');
    assert(typeof still === 'boolean', 'the pictures move or they do not');
    assert(chip.length > 0, 'a graphics chip has a name');

    const broken = new Set(lost);
    const read: string[] = [];
    const { canvas, device } = open_graphics(SIZE);
    device.chip = chip;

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

describe('the watch', () => {
    const screen: Screen = { handheld: false, late: 0, refresh: FRAME, refreshes: 0 };

    beforeAll(() => {
        let now = 0;

        vi.stubGlobal('matchMedia', () => ({ matches: screen.handheld }));
        vi.stubGlobal('devicePixelRatio', 1);
        vi.stubGlobal('document', { hidden: false });

        vi.stubGlobal('requestAnimationFrame', (run: (time: number) => void) => {
            setTimeout(() => {
                now += screen.late > 0 ? REFRESH_LATE : screen.refresh;
                screen.late = Math.max(0, screen.late - 1);
                screen.refreshes += 1;
                run(now);
            });

            return 1;
        });
    });

    afterAll(close_browser);

    afterEach(() => { Object.assign(screen, { handheld: false, late: 0, refresh: FRAME }); });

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

    test.each([
        ['every refresh of a fast screen on a computer', false, 1],
        ['every second refresh of a fast screen on a phone', true, 2],
    ])('draws for %s', async (_, handheld, every) => {
        Object.assign(screen, { handheld, refresh: REFRESH_FAST });
        const { device, watch } = await visit([]);
        await watch.show(create_order(FIRST));
        const before = device.pictures;
        const playing = watch.play();
        await wait_for(() => device.pictures > before + 1);
        const [pictures, refreshes] = [device.pictures, screen.refreshes];
        await wait_for(() => screen.refreshes >= refreshes + REFRESHES);
        const drawn = device.pictures - pictures;
        const share = (screen.refreshes - refreshes) / drawn;
        watch.dispose();
        await playing;

        expect(share).toBeWithin(every - 0.2, every + 0.2);
    });

    async function find_least_width({ canvas }: FakeDevice, count: number): Promise<number> {
        assert(canvas.width > 0, 'the picture has no width');
        assert(count > 0, 'there is nothing to wait for');

        const { refreshes } = screen;
        let least = canvas.width;

        await wait_for(() => {
            least = Math.min(least, canvas.width);

            return screen.refreshes >= refreshes + count;
        });

        assert(least > 0, 'the picture lost its width');

        return least;
    }

    test.each([false, true])('stays as sharp in a new scene (handheld: %p)', async (handheld) => {
        Object.assign(screen, { handheld, refresh: REFRESH_FAST });
        const { device, watch } = await visit([]);
        await watch.show(create_order(FIRST));
        const { width } = device.canvas;
        const playing = watch.play();
        const widths: number[] = [];

        for (const id of [SECOND, FIRST, SECOND]) {
            await wait_for(() => device.shuts.at(-1) === 0);
            await watch.show(create_order(id));
            screen.late = FRAMES_LATE;
            widths.push(await find_least_width(device, REFRESHES / 8));
            await wait_for(() => device.shuts.at(-1) === 1);
            screen.late = FRAMES_LATE;
            widths.push(await find_least_width(device, 2 * REFRESHES));
        }

        watch.dispose();
        await playing;
        expect(Math.min(...widths)).toBeGreaterThanOrEqual(width);
    });

    test('judges each scene by itself and not each step', async () => {
        const forget = spyOn(Pace.prototype, 'forget');
        const { device, watch } = await visit([]);
        const playing = watch.play();
        const counts: number[] = [];

        for (const [id, step] of [[FIRST, 0], [SECOND, 0], [SECOND, 1], [FIRST, 0]] as const) {
            await watch.show(create_order(id, find_need(id), step));
            const shown = device.pictures;
            await wait_for(() => device.pictures > shown + 2 * REFRESHES);
            counts.push(forget.mock.calls.length);
        }

        watch.dispose();
        await playing;
        forget.mockRestore();
        expect(counts).toEqual([1, 2, 2, 3]);
    });

    test('gets softer only for frames that were not spent on loading', async () => {
        Object.assign(screen, { handheld: true, refresh: REFRESH_LATE });
        const { device, watch } = await visit([]);

        const clock = spyOn(performance, 'now');
        let seen = 0;
        let spent = 0;

        clock.mockImplementation(() => {
            const share = device.canvas.width / SIZE.width;
            spent += (device.pictures - seen) * REFRESH_LATE * share ** 2;
            seen = device.pictures;

            return spent;
        });

        await watch.show(create_order(FIRST));
        const { width } = device.canvas;
        const work = spyOn(Queue.prototype, 'take_work').mockReturnValue(true);
        const playing = watch.play();
        const loading = await find_least_width(device, REFRESHES);
        work.mockRestore();
        const late = await find_least_width(device, REFRESHES);
        watch.dispose();
        await playing;
        clock.mockRestore();

        expect(loading).toBe(width);
        expect(late).toBeLessThan(width);
    });

    test.each([false, true])('is sharp if quick pictures are late (%p)', async (handheld) => {
        Object.assign(screen, { handheld, refresh: REFRESH_LATE });
        const { device, watch } = await visit([]);
        const clock = spyOn(performance, 'now');
        clock.mockImplementation(() => 2 * device.pictures);
        await watch.show(create_order(FIRST));
        const { width } = device.canvas;
        const playing = watch.play();
        const least = await find_least_width(device, 2 * REFRESHES);
        watch.dispose();
        await playing;
        clock.mockRestore();

        expect(least).toBe(width);
    });

    test('has one size without a graphics chip', async () => {
        Object.assign(screen, { refresh: 10 * REFRESH_LATE });
        const { device, watch } = await visit([], false, 'llvmpipe');
        const clock = spyOn(performance, 'now');
        clock.mockImplementation(() => 10 * REFRESH_LATE * device.pictures);
        await watch.show(create_order(FIRST));
        const playing = watch.play();
        const least = await find_least_width(device, 2 * REFRESHES);
        const { width } = device.canvas;
        watch.dispose();
        await playing;
        clock.mockRestore();

        expect(least).toBe(SOFTWARE_SHARE * SIZE.width);
        expect(width).toBe(least);
    });

    test('tells its pace how many pixels the window has', async () => {
        const { device, watch } = await visit([]);
        const resize = spyOn(Pace.prototype, 'resize');
        await watch.show(create_order(FIRST));
        const playing = watch.play();
        await wait_for(() => device.pictures > REFRESHES);
        const before = resize.mock.lastCall;
        Object.assign(device.canvas, { 'clientHeight': SIZE.height / 3 });
        watch.fit();
        await wait_for(() => device.pictures > 2 * REFRESHES);
        watch.dispose();
        await playing;
        const after = resize.mock.lastCall;
        resize.mockRestore();

        expect(before).toEqual([SIZE.height * SIZE.width]);
        expect(after).toEqual([SIZE.height / 3 * SIZE.width]);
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
