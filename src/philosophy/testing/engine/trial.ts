import { assert } from '@/assert';
import type { Bench } from '@/philosophy/engine/gauge';
import type { Size } from './gpu';
import type { Moment } from './moment';
import { create_pictures, drop_pictures, type Pictures } from './pictures';
import type { Seen, Stage } from './stage';

export interface Sight {
    readonly moment: Moment;
    readonly seen: Seen;
    readonly size: Size;
}

export class Trial implements Bench {
    private readonly made = new Map<number, Pictures>();
    private readonly sight: Sight;
    private readonly stage: Stage;

    constructor(stage: Stage, sight: Sight) {
        assert(!stage.gpu.gl.isContextLost(), 'the drawing context is lost');
        assert(sight.size.width > 0, 'the picture has no width');

        this.sight = sight;
        this.stage = stage;
    }

    public draw(detail: number): void {
        assert(detail > 0, 'the picture has no detail');
        assert(detail <= 1, 'the picture has more detail than the screen');

        const { moment, seen, size } = this.sight;
        const pictures = this.made.get(detail) ?? this.create(size, detail);
        this.made.set(detail, pictures);
        this.stage.keep(moment, seen, pictures);
    }

    public drop(): void {
        for (const pictures of this.made.values()) drop_pictures(this.stage.gpu, pictures);

        this.made.clear();
        assert(this.made.size === 0, 'a picture is left over');
    }

    public read_clock(): number {
        return performance.now();
    }

    public async wait(): Promise<void> {
        await this.stage.gpu.settle();
    }

    private create({ height, width }: Size, detail: number): Pictures {
        assert(Math.min(height, width) > 0, 'the picture has no size');
        assert(detail > 0, 'the picture has no detail');

        return create_pictures(this.stage.gpu, {
            height: Math.max(1, Math.round(height * detail)),
            width: Math.max(1, Math.round(width * detail)),
        });
    }
}
