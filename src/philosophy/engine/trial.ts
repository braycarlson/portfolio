import { assert } from '@/assert';
import type { Bench } from './gauge';
import type { Gpu } from './gpu';
import type { Picture, PictureFrame } from './picture';

export interface Sight {
    readonly density: number;
    readonly frame: PictureFrame;
    readonly height: number;
    readonly width: number;
}

export class Trial implements Bench {
    private detail = 1;
    private readonly gpu: Gpu;
    private readonly picture: Picture;
    private readonly sight: Sight;

    constructor(gpu: Gpu, picture: Picture, sight: Sight) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
        assert(typeof picture.draw === 'function', 'the draw method is not a function');
        assert(Math.min(sight.height, sight.width) > 0, 'the picture size is not positive');
        assert(sight.density > 0, 'the pixel density is not positive');

        this.gpu = gpu;
        this.picture = picture;
        this.sight = sight;
    }

    private resize(detail: number): void {
        assert(detail > 0, 'the detail level is not positive');
        assert(detail <= 1, 'the detail level is greater than 1');

        if (this.detail === detail) return;

        const { density, height, width } = this.sight;
        const tall = Math.max(2, Math.round(height * detail));
        const wide = Math.max(2, Math.round(width * detail));
        this.detail = detail;
        this.picture.resize(wide, tall, density * tall / height);
    }

    public draw(detail: number): void {
        assert(detail > 0, 'the detail level is not positive');

        this.resize(detail);
        this.picture.draw(this.sight.frame);
    }

    public read_clock(): number {
        return performance.now();
    }

    public restore(): void {
        this.resize(1);
    }

    public async wait(): Promise<void> {
        await this.gpu.settle();
    }
}
