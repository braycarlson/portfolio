import { assert } from '@/assert';
import type { Gpu, Picture, Size } from './gpu';

export const BLOOMS = 4;

export interface Pictures {
    readonly before: Picture;
    readonly blooms: readonly Picture[];
    readonly far: Picture;
    readonly fore: Picture;
    readonly known: Picture;
    readonly scene: Picture;
    readonly shades: Picture;
    readonly soft: Picture;
    readonly veil: Picture;
}

export function create_pictures(gpu: Gpu, size: Size): Pictures {
    assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
    assert(Math.min(size.width, size.height) > 0, 'the picture size is not positive');

    const { gl, light } = gpu;
    const half = shrink(size, 2);
    const quarter = shrink(size, 4);

    return {
        before: gpu.create_picture(size, gl.RGBA8, false),
        blooms: Array.from({ length: BLOOMS }, (_, index) => (
            gpu.create_picture(shrink(size, 2 ** (index + 2)), light, false)
        )),
        far: gpu.create_picture(half, light, true),
        fore: gpu.create_picture(quarter, gl.SRGB8_ALPHA8, false),
        known: gpu.create_picture(quarter, gl.RGBA16F, false),
        scene: gpu.create_picture(size, light, true),
        shades: gpu.create_picture(half, gl.RGBA8, false),
        soft: gpu.create_picture(quarter, gl.RGBA16F, false),
        veil: gpu.create_picture(quarter, gl.SRGB8_ALPHA8, false),
    };
}

export function drop_pictures(gpu: Gpu, pictures: Pictures): void {
    assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');
    assert(pictures.blooms.length === BLOOMS, 'the number of bloom pictures is incorrect');

    const { blooms, ...others } = pictures;

    for (const picture of [...blooms, ...Object.values(others)]) gpu.drop_picture(picture);
}

export function find_disc({ height, width }: Size, share: number): readonly number[] {
    assert(Math.min(width, height) > 0, 'the picture size is not positive');
    assert(share > 0, 'the blur radius is not positive');

    return [height * share, 1 / width, 1 / height];
}

export function is_same(left: Size, right: Size): boolean {
    assert(left.width > 0, 'the width of the first picture is not positive');
    assert(right.width > 0, 'the width of the second picture is not positive');

    return left.width === right.width ? left.height === right.height : false;
}

function shrink({ height, width }: Size, by: number): Size {
    assert(by >= 1, 'the reduction factor is less than 1');
    assert(Math.min(width, height) > 0, 'the picture size is not positive');

    return {
        height: Math.max(1, Math.round(height / by)),
        width: Math.max(1, Math.round(width / by)),
    };
}
