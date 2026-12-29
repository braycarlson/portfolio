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
        assert(parents.length > 0, 'the list of parent joints is empty');
        assert(parents.length === rest.length, 'the numbers of parents and rest positions differ');
        assert(parents.every((parent, slot) => parent < slot), 'a parent is not before its joint');

        this.count = parents.length;
        this.parents = parents;
        this.placed = new Uint8Array(parents.length);
        this.poses = parents.map(() => create_affine());

        this.reaches = parents.map((parent, slot) => (
            subtract(at(rest, slot), at(rest, Math.max(0, parent)))
        ));
    }

    public follow(slot: number, local: Basis): void {
        assert(slot < this.count, 'the joint index is out of range');
        assert(is_basis(local), 'the local rotation is not a valid basis');

        const parent = at(this.parents, slot);
        assert(this.has(parent), 'the parent joint is not placed');

        write_affine(this.held, local, at(this.reaches, slot));
        chain(at(this.poses, slot), at(this.poses, parent), this.held);
        this.placed[slot] = 1;
    }

    public has(slot: number): boolean {
        assert(slot < this.count, 'the joint index is out of range');

        return this.placed[slot] === 1;
    }

    public put(slot: number, { place, turned }: Joint): void {
        assert(slot < this.count, 'the joint index is out of range');
        assert(is_vector(place), 'the position of the joint is not a valid vector');
        assert(is_basis(turned), 'the rotation of the joint is not a valid basis');

        write_affine(at(this.poses, slot), turned, place);
        this.placed[slot] = 1;
    }

    public read(slot: number): Float64Array {
        assert(this.has(slot), 'the joint is not placed');

        return at(this.poses, slot);
    }

    public read_joint(slot: number): Joint {
        assert(slot < this.count, 'the joint index is out of range');

        const pose = this.read(slot);

        return { place: read_shift(pose), turned: read_turn(pose) };
    }
}
