import { assert } from '@/assert';
import { create_kit_sources, create_shared_sources, create_sparks_source, type Kit } from './kit';
import type { Gpu, Program, ProgramLink, ProgramSource } from './gpu';
import type { KitPrograms, SharedPrograms } from './picture';

type KitPart = 'bounce' | 'fog' | 'glow' | 'scene' | 'sparks';

interface Order {
    readonly links: Map<KitPart, ProgramLink>;
    readonly sources: Map<KitPart, ProgramSource>;
}

export type Linker = Pick<Gpu, 'busy' | 'finish' | 'is_linked' | 'link'>;

export class Programs {
    private readonly built = new Map<Kit, KitPrograms>();
    private readonly kits: readonly Kit[];
    private readonly linker: Linker;
    private readonly multipass: boolean;
    private readonly orders = new Map<Kit, Order>();
    private page = 0;
    private shared: SharedPrograms | null = null;
    private readonly shared_links: ReadonlyMap<string, ProgramLink>;

    constructor(linker: Linker, kits: readonly Kit[], multipass: boolean) {
        assert(kits.length > 0, 'there are no programs to build');
        assert(typeof linker.link === 'function', 'nothing builds the programs');

        const sources = Object.entries(create_shared_sources(multipass));
        this.kits = kits;
        this.linker = linker;
        this.multipass = multipass;

        this.shared_links = new Map(sources.flatMap(([name, source]) => (
            source ? [[name, linker.link(source)] as const] : []
        )));
    }

    private get next(): Kit | null {
        const { built, kits, page } = this;
        const ahead = [...kits.slice(page), ...kits.slice(0, page)];
        assert(ahead.length === kits.length, 'a page got lost');

        return ahead.find((kit) => !built.has(kit)) ?? null;
    }

    private get waiting(): readonly ProgramLink[] {
        const links = [...this.orders.values()].flatMap((order) => [...order.links.values()]);

        return this.shared ? links : [...this.shared_links.values(), ...links];
    }

    private finish(kit: Kit, { links, sources }: Order): void {
        assert(!this.built.has(kit), 'the programs are already built');
        assert(sources.size === 0, 'a part of the programs was never ordered');
        assert(links.size > 1, 'a scene needs a program for its fog as well');

        const { linker } = this;

        const finished = new Map([...links].map(([part, link]) => (
            [part, linker.finish(link)] as const
        )));

        this.built.set(kit, {
            bounce: finished.get('bounce') ?? null,
            fog: find_program(finished, 'fog'),
            glow: finished.get('glow') ?? null,
            scene: find_program(finished, 'scene'),
            sparks: finished.get('sparks') ?? null,
            sparks_total: kit.sparks?.total ?? 0,
        });

        this.orders.delete(kit);
    }

    private finish_shared(): void {
        assert(this.shared === null, 'the programs are already built');

        const { linker } = this;
        const links = [...this.shared_links];
        const finished = links.map(([name, link]) => [name, linker.finish(link)] as const);
        this.shared = { fxaa: null, ...Object.fromEntries(finished) } as SharedPrograms;
    }

    private order(kit: Kit, count: number): void {
        assert(this.kits.includes(kit), 'nobody announced this kit');
        assert(count > 0, 'nothing is ordered');

        const { linker, orders } = this;
        const order = orders.get(kit) ?? { links: new Map(), sources: this.write(kit) };
        orders.set(kit, order);

        for (const [part, source] of [...order.sources].slice(0, count)) {
            order.links.set(part, linker.link(source));
            order.sources.delete(part);
        }
    }

    private write(kit: Kit): Map<KitPart, ProgramSource> {
        assert(!this.built.has(kit), 'the programs are already built');
        assert(!kit.sparks || kit.sparks.total > 0, 'sparks without a single one draw nothing');

        const { bounce, fog, glow, scene } = create_kit_sources(kit, this.multipass);
        const sparks = kit.sparks ? create_sparks_source(kit.sparks, kit.constants ?? {}) : null;
        const parts = Object.entries({ scene, bounce, fog, glow, sparks });

        return new Map(parts.flatMap(([part, source]) => (
            source ? [[part as KitPart, source] as const] : []
        )));
    }

    public get building(): boolean {
        return this.orders.size > 0;
    }

    public get left(): number {
        return new Set(this.kits.filter((kit) => !this.built.has(kit))).size;
    }

    public advance(eager: boolean): void {
        assert(this.built.size <= this.kits.length, 'there are more programs than asked for');

        const { linker, multipass, orders } = this;

        if (!this.waiting.every((link) => linker.is_linked(link))) return;

        if (!this.shared) this.finish_shared();

        for (const [kit, order] of orders) {
            if (order.sources.size === 0) this.finish(kit, order);
        }

        const next = eager ? [...orders.keys()][0] ?? this.next : null;
        const serial = multipass ? linker.busy : false;

        if (next) this.order(next, serial ? 1 : Infinity);
    }

    public find_kit(kit: Kit): KitPrograms | null {
        assert(this.kits.includes(kit), 'nobody announced this kit');

        return this.built.get(kit) ?? null;
    }

    public find_shared(): SharedPrograms | null {
        return this.shared;
    }

    public look_from(page: number): void {
        assert(page >= 0, 'the pages are counted from zero');
        assert(page < this.kits.length, 'there is no such page');

        this.page = page;
    }

    public request(kit: Kit): void {
        assert(this.kits.includes(kit), 'nobody announced this kit');

        if (this.built.has(kit)) return;

        this.order(kit, Infinity);
    }
}

function find_program(programs: ReadonlyMap<KitPart, Program>, part: KitPart): Program {
    assert(programs.size > 0, 'there are no programs');

    const program = programs.get(part);
    assert(program !== undefined, `the ${part} has no program`);

    return program;
}
