import { assert } from '@/assert';
import { at, is_vector, type Pair } from '@/philosophy/engine/vector';
import type { Copies, Gpu } from './gpu';
import type { Moment, Sprite } from './moment';
import { SHEETS } from './sheets';
import { DISTANCE } from './view';
import { PERIOD, wrap } from './wrap';

const DISTANT = -400;
const FORE = 110;
const FORE_MOST = 600;
const PARTS = 4;
const REACH_MORE = 220;
const REACH_STEP = 128;
const ROAM_MOST = 64;
const SPRITES_MOST = 2400;

export interface Layer {
    readonly copies: Copies;
    count: number;
}

interface Placed {
    readonly depth: number;
    readonly sprite: Sprite;
    readonly x: number;
}

interface Shown {
    readonly reach: Pair;
    readonly set: readonly Sprite[];
    readonly sharp: number;
    readonly way: number;
}

interface Split {
    readonly far: readonly Sprite[];
    readonly fore: readonly Sprite[];
    readonly near: readonly Sprite[];
    readonly sharp: number;
}

export class Crowd {
    public readonly far: Layer;
    public readonly fore: Layer;
    public readonly near: Layer;
    public readonly roam: Layer;
    private readonly gpu: Gpu;
    private shown: Shown | null = null;
    private readonly splits = new WeakMap<readonly Sprite[], Split>();

    constructor(gpu: Gpu) {
        assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');

        this.gpu = gpu;
        this.far = { copies: gpu.create_copies(SPRITES_MOST, PARTS), count: 0 };
        this.fore = { copies: gpu.create_copies(FORE_MOST, PARTS), count: 0 };
        this.near = { copies: gpu.create_copies(SPRITES_MOST, PARTS), count: 0 };
        this.roam = { copies: gpu.create_copies(ROAM_MOST, PARTS), count: 0 };
    }

    public gather(moment: Moment, reach: Pair): void {
        assert(reach[0] < reach[1], 'the visible range is empty');
        assert(moment.way >= 0, 'the distance is negative');

        const { set, sharp, sprites, water, way } = moment;
        const wide = widen(reach);
        const { far, fore, near } = this.split(moment);

        if (!is_shown(this.shown, { reach: wide, set, sharp, way })) {
            const distant = spread(far, wide, way);
            this.fill(this.far, water ? distant : distant.reverse());
            this.fill(this.fore, spread(fore, wide, way));
            this.shown = { reach: wide, set, sharp, way };
        }

        const moving = sprites.map(place_sprite);
        const here = moving.filter(({ depth }) => depth >= DISTANT);
        const there = moving.filter(({ depth }) => depth < DISTANT);
        this.fill(this.near, [...spread(near, wide, way), ...here].sort(compare));
        this.fill(this.roam, there.sort(compare));
    }

    private fill(layer: Layer, sprites: readonly Placed[]): void {
        assert(sprites.length <= layer.copies.most, 'the number of sprites exceeds the capacity');
        assert(layer.count >= 0, 'the number of sprites is negative');

        const { copies } = layer;

        for (const [index, { sprite, x }] of sprites.entries()) {
            write_sprite(copies.values, index, sprite, x);
        }

        layer.count = sprites.length;
        this.gpu.send_copies(copies, sprites.length);
    }

    private split({ area, set, sharp }: Moment): Split {
        assert(area.length > 0, 'the area name is empty');
        assert(set.length > 0, 'the set has no sprites');
        assert(sharp < FORE, 'the sharp depth range is empty');

        const known = this.splits.get(set);

        if (known?.sharp === sharp) return known;

        const fore = set.filter(({ place }) => place[2] > FORE);

        const far = set.filter(({ place, sheet }) => (
            sheet === area ? place[2] < sharp : place[2] < DISTANT
        ));

        const near = set.filter((sprite) => !fore.includes(sprite) && !far.includes(sprite));
        const made = { far, fore, near, sharp };
        assert(far.length + fore.length + near.length === set.length, 'the sprite counts differ');
        this.splits.set(set, made);

        return made;
    }
}

function compare(left: Placed, right: Placed): number {
    assert(Number.isFinite(left.depth), 'the depth of the first sprite is not finite');
    assert(Number.isFinite(right.depth), 'the depth of the second sprite is not finite');

    return left.depth - right.depth;
}

function is_shown(shown: Shown | null, { reach, set, sharp, way }: Shown): boolean {
    assert(shown !== undefined, 'the previous state of the crowd is undefined');
    assert(reach[0] < reach[1], 'the visible range is empty');
    assert(set.length > 0, 'the set has no sprites');
    assert(sharp < FORE, 'the sharp depth range is empty');
    assert(way >= 0, 'the distance is negative');

    if (shown === null) return false;
    if (shown.set !== set) return false;
    if (shown.sharp !== sharp) return false;
    if (shown.way !== way) return false;

    return shown.reach.every((value, index) => value === at(reach, index));
}

function place_sprite(sprite: Sprite): Placed {
    assert(is_vector(sprite.place), 'the position of the sprite is not a valid vector');

    const { ahead = 0, place } = sprite;
    assert(ahead >= 0, 'the depth offset of the sprite is negative');

    return { depth: place[2] + ahead, sprite, x: place[0] };
}

function spread(sprites: readonly Sprite[], reach: Pair, way: number): Placed[] {
    assert(sprites.length <= SPRITES_MOST, 'the number of sprites exceeds the maximum');
    assert(reach[0] < reach[1], 'the visible range is empty');
    assert(way >= 0, 'the distance is negative');

    const spots: Placed[] = [];

    for (const sprite of sprites) {
        const { depth, x } = place_sprite(sprite);
        const far = 1 - depth / DISTANCE;
        const left = reach[0] * far - REACH_MORE;
        const right = reach[1] * far + REACH_MORE;
        const first = left + wrap(x - way - left, PERIOD);
        const count = Math.max(0, Math.ceil((right - first) / PERIOD));

        for (let index = 0; index < count; index += 1) {
            spots.push({ depth, sprite, x: first + index * PERIOD });
        }
    }

    return spots;
}

function widen([left, right]: Pair): Pair {
    assert(Number.isFinite(left), 'the left end of the visible range is not finite');
    assert(Number.isFinite(right), 'the right end of the visible range is not finite');

    return [
        Math.floor(left / REACH_STEP) * REACH_STEP,
        Math.ceil(right / REACH_STEP) * REACH_STEP,
    ];
}

function write_sprite(values: Float32Array, index: number, sprite: Sprite, x: number): void {
    assert(values.length >= (index + 1) * PARTS * 4, 'the buffer is too small for the sprite');
    assert(index >= 0, 'the sprite index is negative');
    assert(sprite.size !== 0, 'the size of the sprite is zero');
    assert(Number.isFinite(x), 'the x coordinate of the sprite is not finite');

    const {
        ahead = 0,
        cast = 1,
        flip = false,
        frame,
        glow = 0,
        lies = false,
        lit = 1,
        place,
        reflection = false,
        sheet,
        size = 1,
        sway = 0,
    } = sprite;

    const { cell, left, page, top } = at(SHEETS[sheet].frames, frame);
    const start = index * PARTS * 4;
    values[start] = x;
    values[start + 1] = place[1];
    values[start + 2] = place[2];
    values[start + 3] = flip ? -size : size;
    values.set(cell, start + 4);
    values[start + 8] = left;
    values[start + 9] = top;
    values[start + 10] = page;
    values[start + 11] = sway;
    values[start + 12] = glow;
    values[start + 13] = lit;
    values[start + 14] = cast;
    values[start + 15] = ahead > 0 ? -ahead : reflection ? 2 : Number(lies);
}
