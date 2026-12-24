import { describe, expect, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { create_kit_sources, KIT_PLAIN, type Kit } from '../kit';
import { create_walls_kit } from '../kits';
import { Programs, type Linker } from '../programs';
import type { Program, ProgramLink, ProgramSource } from '../gpu';

const KIT_NARROW = create_walls_kit(1);
const KIT_WIDE = create_walls_kit(3);
const KITS = Object.freeze([KIT_PLAIN, KIT_NARROW, KIT_PLAIN, KIT_WIDE]);

class FakeLinker implements Linker {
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

function count_orders({ orders }: FakeLinker, kit: Kit): number {
    assert(KITS.includes(kit), 'no page uses this kit');
    assert(orders.length > 0, 'nothing is ordered yet');

    const { scene } = create_kit_sources(kit);

    return orders.filter((fragment) => fragment === scene.fragment).length;
}

function start(): { linker: FakeLinker; programs: Programs } {
    const linker = new FakeLinker();
    const programs = new Programs(linker, KITS);
    programs.request(KIT_PLAIN);

    return { linker, programs };
}

describe('programs are built ahead of the pages that need them', () => {
    test('nothing is ready until the browser is done', () => {
        const { linker, programs } = start();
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
        const { linker, programs } = start();

        for (let frame = 0; frame < 10; frame += 1) {
            linker.settle();
            programs.advance(false);
        }

        expect(programs.left).toBe(2);
        expect(count_orders(linker, KIT_NARROW) + count_orders(linker, KIT_WIDE)).toBe(0);
    });

    test('everything is built once, one kit after another, in the order of the pages', () => {
        const { linker, programs } = start();
        const waiting: number[] = [];

        for (let frame = 0; frame < 10; frame += 1) {
            linker.settle();
            programs.advance(true);
            waiting.push(programs.left);

            const [narrow, wide] = [KIT_NARROW, KIT_WIDE].map((kit) => count_orders(linker, kit));

            if (programs.left === 2) expect([narrow, wide]).toEqual([1, 0]);
        }

        expect(waiting.slice(0, 4)).toEqual([2, 1, 0, 0]);
        expect(KITS.map((kit) => count_orders(linker, kit))).toEqual([1, 1, 1, 1]);
        expect(KITS.every((kit) => programs.find_kit(kit) !== null)).toBeTrue();
    });

    test('a page that somebody asks for goes first', () => {
        const { linker, programs } = start();
        linker.settle();
        programs.advance(false);
        programs.request(KIT_WIDE);
        programs.request(KIT_WIDE);
        linker.settle();
        programs.advance(false);

        expect(programs.find_kit(KIT_WIDE)).not.toBeNull();
        expect(programs.find_kit(KIT_NARROW)).toBeNull();
        expect(count_orders(linker, KIT_WIDE)).toBe(1);
    });
});
