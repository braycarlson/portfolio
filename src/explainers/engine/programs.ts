import { assert } from '@/utils/assert';
import { create_kit_sources, create_shared_sources, create_sparks_source, type Kit } from './kit';
import type { Gpu, ProgramLink } from './gpu';
import type { KitPrograms, SharedPrograms } from './picture';

interface KitLinks {
    readonly fog: ProgramLink;
    readonly glow: ProgramLink | null;
    readonly scene: ProgramLink;
    readonly sparks: ProgramLink | null;
}

export type Linker = Pick<Gpu, 'finish' | 'is_linked' | 'link'>;

export class Programs {
    private readonly built = new Map<Kit, KitPrograms>();
    private readonly kits: readonly Kit[];
    private readonly linker: Linker;
    private readonly links = new Map<Kit, KitLinks>();
    private shared: SharedPrograms | null = null;
    private readonly shared_links: ReadonlyMap<string, ProgramLink>;

    constructor(linker: Linker, kits: readonly Kit[]) {
        assert(kits.length > 0, 'there are no programs to build');
        assert(typeof linker.link === 'function', 'nothing builds the programs');

        const sources = Object.entries(create_shared_sources());
        this.kits = [...new Set(kits)];
        this.linker = linker;
        this.shared_links = new Map(sources.map(([name, source]) => [name, linker.link(source)]));
    }

    private get waiting(): readonly ProgramLink[] {
        const kits = [...this.links.values()].flatMap(({ fog, glow, scene, sparks }) => {
            return [fog, glow, scene, sparks].filter((link) => link !== null);
        });

        return this.shared ? kits : [...this.shared_links.values(), ...kits];
    }

    private finish(kit: Kit, { fog, glow, scene, sparks }: KitLinks): void {
        assert(!this.built.has(kit), 'the programs are already built');
        assert(fog !== scene, 'the fog and the scene are two programs');
        assert(glow !== scene, 'the glow and the scene are two programs');
        assert(sparks !== scene, 'the sparks and the scene are two programs');

        const { linker } = this;

        this.built.set(kit, {
            fog: linker.finish(fog),
            glow: glow ? linker.finish(glow) : null,
            scene: linker.finish(scene),
            sparks: sparks ? linker.finish(sparks) : null,
            sparks_total: kit.sparks?.total ?? 0,
        });
    }

    private finish_shared(): void {
        assert(this.shared === null, 'the programs are already built');

        const { linker } = this;
        const links = [...this.shared_links];
        const finished = links.map(([name, link]) => [name, linker.finish(link)] as const);
        this.shared = Object.fromEntries(finished) as SharedPrograms;
    }

    public get left(): number {
        return this.kits.filter((kit) => !this.built.has(kit)).length;
    }

    public advance(eager: boolean): void {
        assert(this.built.size <= this.kits.length, 'there are more programs than asked for');

        if (!this.waiting.every((link) => this.linker.is_linked(link))) return;

        if (!this.shared) this.finish_shared();

        for (const [kit, links] of this.links) this.finish(kit, links);

        this.links.clear();

        const next = eager ? this.kits.find((kit) => !this.built.has(kit)) : undefined;

        if (next) this.request(next);
    }

    public find_kit(kit: Kit): KitPrograms | null {
        assert(this.kits.includes(kit), 'nobody announced this kit');

        return this.built.get(kit) ?? null;
    }

    public find_shared(): SharedPrograms | null {
        return this.shared;
    }

    public request(kit: Kit): void {
        assert(this.kits.includes(kit), 'nobody announced this kit');
        assert(!kit.sparks || kit.sparks.total > 0, 'sparks without a single one draw nothing');

        if (this.built.has(kit)) return;
        if (this.links.has(kit)) return;

        const { linker } = this;
        const { fog, glow, scene } = create_kit_sources(kit);
        const sparks = kit.sparks ? create_sparks_source(kit.sparks, kit.constants ?? {}) : null;

        this.links.set(kit, {
            fog: linker.link(fog),
            glow: glow ? linker.link(glow) : null,
            scene: linker.link(scene),
            sparks: sparks ? linker.link(sparks) : null,
        });
    }
}
