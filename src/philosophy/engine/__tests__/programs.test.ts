import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { create_kit_sources, KIT_PLAIN, type Kit } from '../kit';
import { create_walls_kit } from '../kits';
import { Programs, type Linker } from '../programs';
import type { Program, ProgramLink, ProgramSource } from '../gpu';

const KIT_NARROW = create_walls_kit(1);
const KIT_WIDE = create_walls_kit(3);
const KITS = Object.freeze([KIT_PLAIN, KIT_NARROW, KIT_PLAIN, KIT_WIDE]);
const PAGE_WIDE = 3;

class FakeLinker implements Linker {
    public busy = false;
    private readonly linked = new Set<ProgramLink>();
    private readonly ordered = new Map<ProgramLink, string>();
    private readonly taken = new Set<ProgramLink>();

    public get orders(): readonly string[] {
        return [...this.ordered.values()];
    }

    public finish(link: ProgramLink): Program {
        assert(this.linked.has(link), 'asking too early stops the page');
        assert(!this.taken.has(link), 'a program is finished once');

        this.taken.add(link);

        return { handle: link.handle, slots: [] };
    }

    public is_linked(link: ProgramLink): boolean {
        assert(this.ordered.has(link), 'nobody ordered this program');

        return this.linked.has(link);
    }

    public link({ fragment }: ProgramSource): ProgramLink {
        assert(fragment.length > 0, 'the shader is empty');

        const link = { done: {}, handle: {}, shaders: [] } as unknown as ProgramLink;
        this.ordered.set(link, fragment);

        return link;
    }

    public settle(): void {
        for (const link of this.ordered.keys()) this.linked.add(link);
    }
}

function count_orders({ orders }: FakeLinker, kit: Kit, multipass: boolean): number {
    assert(KITS.includes(kit), 'no page uses this kit');
    assert(orders.length > 0, 'nothing is ordered yet');

    const { scene } = create_kit_sources(kit, multipass);

    return orders.filter((fragment) => fragment === scene.fragment).length;
}

function start(multipass: boolean): { linker: FakeLinker; programs: Programs } {
    const linker = new FakeLinker();
    const programs = new Programs(linker, KITS, multipass);
    programs.request(KIT_PLAIN);

    return { linker, programs };
}

describe.each<[string, boolean]>([
    ['a computer', false],
    ['a phone', true],
])('programs are built ahead of the pages that need them on %s', (_, multipass) => {
    test('nothing is ready until the browser is done', () => {
        const { linker, programs } = start(multipass);
        programs.advance(true);

        expect(programs.find_shared()).toBeNull();
        expect(programs.find_kit(KIT_PLAIN)).toBeNull();

        linker.settle();
        programs.advance(false);

        expect(programs.find_shared()).not.toBeNull();
        expect(programs.find_kit(KIT_PLAIN)).not.toBeNull();
        expect(programs.left).toBe(2);
    });

    test('only what is wanted is built while the picture moves', () => {
        const { linker, programs } = start(multipass);

        for (let frame = 0; frame < 10; frame += 1) {
            linker.settle();
            programs.advance(false);
        }

        expect(programs.left).toBe(2);

        const early = [KIT_NARROW, KIT_WIDE].map((kit) => count_orders(linker, kit, multipass));

        expect(early).toEqual([0, 0]);
    });

    test('everything is built once, one kit after another, in the order of the pages', () => {
        const { linker, programs } = start(multipass);
        const waiting: number[] = [];

        for (let frame = 0; frame < 10; frame += 1) {
            linker.settle();
            programs.advance(true);
            waiting.push(programs.left);

            const orders = [KIT_NARROW, KIT_WIDE].map((kit) => (
                count_orders(linker, kit, multipass)
            ));

            if (programs.left === 2) expect(orders).toEqual([1, 0]);
        }

        expect(waiting.slice(0, 4)).toEqual([2, 1, 0, 0]);
        expect(new Set(linker.orders).size).toBe(linker.orders.length);
        expect(KITS.every((kit) => programs.find_kit(kit) !== null)).toBeTrue();
    });

    test('a page that somebody asks for goes first', () => {
        const { linker, programs } = start(multipass);
        linker.settle();
        programs.advance(false);
        programs.request(KIT_WIDE);
        programs.request(KIT_WIDE);
        linker.settle();
        programs.advance(false);

        expect(programs.find_kit(KIT_WIDE)).not.toBeNull();
        expect(programs.find_kit(KIT_NARROW)).toBeNull();
        expect(count_orders(linker, KIT_WIDE, multipass)).toBe(1);
    });

    test('the pages after the one that is shown go first', () => {
        const { linker, programs } = start(multipass);
        programs.look_from(PAGE_WIDE);
        const built: (Kit | undefined)[] = [];

        for (let frame = 0; frame < 10; frame += 1) {
            linker.settle();
            programs.advance(true);

            built.push([KIT_NARROW, KIT_WIDE].find((kit) => programs.find_kit(kit)));

            if (programs.left < 2) break;
        }

        expect(built.at(-1)).toBe(KIT_WIDE);
        expect(programs.left).toBe(1);
    });

    test('the second rays have programs of their own where one for all is too large', () => {
        const { linker, programs } = start(multipass);
        linker.settle();
        programs.advance(false);

        const kit = programs.find_kit(KIT_PLAIN);
        const shared = programs.find_shared();
        const more = [kit?.bounce, shared?.fxaa];

        expect(more.every((program) => program !== undefined)).toBeTrue();
        expect(more.map((program) => program !== null)).toEqual(more.map(() => multipass));
    });
});

describe('a browser that stops for every program', () => {
    test.each<[string, boolean, number]>([
        ['a phone builds one after another, so that a tap waits for one at most', true, 1],
        ['a computer builds a whole page at once', false, 2],
    ])('%s', (_, multipass, most) => {
        const { linker, programs } = start(multipass);
        linker.busy = true;
        linker.settle();
        programs.advance(false);
        const counts: number[] = [];

        for (let frame = 0; frame < 20; frame += 1) {
            if (programs.left === 0) break;

            const before = linker.orders.length;
            programs.advance(true);
            counts.push(linker.orders.length - before);
            linker.settle();
        }

        expect(programs.left).toBe(0);
        expect(Math.max(...counts)).toBe(most);
    });

    test('a page that is half built is finished at once when somebody asks for it', () => {
        const { linker, programs } = start(true);
        linker.busy = true;
        linker.settle();
        programs.advance(true);

        expect(programs.building).toBeTrue();
        expect(count_orders(linker, KIT_NARROW, true)).toBe(1);

        programs.request(KIT_NARROW);
        const ordered = linker.orders.length;
        programs.request(KIT_NARROW);
        linker.settle();
        programs.advance(false);

        expect(linker.orders.length).toBe(ordered);
        expect(new Set(linker.orders).size).toBe(ordered);
        expect(programs.find_kit(KIT_NARROW)).not.toBeNull();
        expect(programs.building).toBeFalse();
    });
});
