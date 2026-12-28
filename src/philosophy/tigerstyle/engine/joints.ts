import { assert } from '@/assert';
import { at, is_vector, subtract, type Vector } from '@/philosophy/engine/vector';
import { chain, create_affine, read_shift, read_turn, write_affine } from './affine';
import { is_basis, type Basis } from './basis';

export interface Joint {
    readonly place: Vector;
    readonly turned: Basis;
}

export class Joints {
    public readonly count: number;
    private readonly held = create_affine();
    private readonly parents: readonly number[];
    private readonly placed: Uint8Array;
    private readonly poses: readonly Float64Array[];
    private readonly reaches: readonly Vector[];

    constructor(parents: readonly number[], rest: readonly Vector[]) {
        assert(parents.length > 0, 'a player has no joints');
        assert(parents.length === rest.length, 'every joint rests somewhere');
        assert(parents.every((parent, slot) => parent < slot), 'a joint hangs on a later one');

        this.count = parents.length;
        this.parents = parents;
        this.placed = new Uint8Array(parents.length);
        this.poses = parents.map(() => create_affine());

        this.reaches = parents.map((parent, slot) => (
            subtract(at(rest, slot), at(rest, Math.max(0, parent)))
        ));
    }

    public follow(slot: number, local: Basis): void {
        assert(slot < this.count, 'the player has no such joint');
        assert(is_basis(local), 'a joint has a turn');

        const parent = at(this.parents, slot);
        assert(this.has(parent), 'the joint that holds this one was never placed');

        write_affine(this.held, local, at(this.reaches, slot));
        chain(at(this.poses, slot), at(this.poses, parent), this.held);
        this.placed[slot] = 1;
    }

    public has(slot: number): boolean {
        assert(slot < this.count, 'the player has no such joint');

        return this.placed[slot] === 1;
    }

    public put(slot: number, { place, turned }: Joint): void {
        assert(slot < this.count, 'the player has no such joint');
        assert(is_vector(place), 'a joint is somewhere');
        assert(is_basis(turned), 'a joint has a turn');

        write_affine(at(this.poses, slot), turned, place);
        this.placed[slot] = 1;
    }

    public read(slot: number): Float64Array {
        assert(this.has(slot), 'the joint was never placed');

        return at(this.poses, slot);
    }

    public read_joint(slot: number): Joint {
        assert(slot < this.count, 'the player has no such joint');

        const pose = this.read(slot);

        return { place: read_shift(pose), turned: read_turn(pose) };
    }
}
