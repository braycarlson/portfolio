import { assert } from '@/assert';
import { is_vector, VECTOR_ZERO, type Vector } from '@/philosophy/engine/vector';
import { BASIS_STILL, is_basis, type Basis } from './basis';

const COLUMNS = 4;

export const AFFINE_FIELDS = 12;

export type Affine = Float32Array | Float64Array;

export function chain(into: Affine, outer: Affine, inner: Affine): void {
    assert(into !== outer, 'the output matrix is the same array as the outer matrix');
    assert(into !== inner, 'the output matrix is the same array as the inner matrix');
    assert(inner.length === AFFINE_FIELDS, 'the inner matrix does not have 12 elements');

    for (let row = 0; row < AFFINE_FIELDS; row += COLUMNS) {
        const x = outer[row] ?? 0;
        const y = outer[row + 1] ?? 0;
        const z = outer[row + 2] ?? 0;
        const moved = x * (inner[3] ?? 0) + y * (inner[7] ?? 0) + z * (inner[11] ?? 0);
        into[row] = x * (inner[0] ?? 0) + y * (inner[4] ?? 0) + z * (inner[8] ?? 0);
        into[row + 1] = x * (inner[1] ?? 0) + y * (inner[5] ?? 0) + z * (inner[9] ?? 0);
        into[row + 2] = x * (inner[2] ?? 0) + y * (inner[6] ?? 0) + z * (inner[10] ?? 0);
        into[row + 3] = (outer[row + 3] ?? 0) + moved;
    }
}

export function create_affine(turned = BASIS_STILL, shift = VECTOR_ZERO): Float64Array {
    assert(is_basis(turned), 'the rotation is not a valid basis');
    assert(is_vector(shift), 'the translation is not a valid vector');

    const made = new Float64Array(AFFINE_FIELDS);
    write_affine(made, turned, shift);

    return made;
}

export function is_affine(affine: Affine): boolean {
    assert(affine.length === AFFINE_FIELDS, 'the affine matrix does not have 12 elements');

    let sum = 0;

    for (let field = 0; field < AFFINE_FIELDS; field += 1) sum += affine[field] ?? 0;

    return Number.isFinite(sum);
}

export function move_pivot(into: Affine, posed: Affine, pivot: Vector): void {
    assert(into.length === AFFINE_FIELDS, 'the output matrix does not have 12 elements');
    assert(pivot.length === 3, 'the pivot does not have 3 coordinates');
    assert(posed.length === AFFINE_FIELDS, 'the pose matrix does not have 12 elements');

    for (let row = 0; row < AFFINE_FIELDS; row += COLUMNS) {
        const x = posed[row] ?? 0;
        const y = posed[row + 1] ?? 0;
        const z = posed[row + 2] ?? 0;
        into[row] = x;
        into[row + 1] = y;
        into[row + 2] = z;
        into[row + 3] = (posed[row + 3] ?? 0) - (x * pivot[0] + y * pivot[1] + z * pivot[2]);
    }
}

export function read_shift(affine: Affine): Vector {
    assert(affine.length === AFFINE_FIELDS, 'the affine matrix does not have 12 elements');

    return [affine[3] ?? 0, affine[7] ?? 0, affine[11] ?? 0];
}

export function read_turn(affine: Affine): Basis {
    assert(affine.length === AFFINE_FIELDS, 'the affine matrix does not have 12 elements');

    return [
        [affine[0] ?? 0, affine[4] ?? 0, affine[8] ?? 0],
        [affine[1] ?? 0, affine[5] ?? 0, affine[9] ?? 0],
        [affine[2] ?? 0, affine[6] ?? 0, affine[10] ?? 0],
    ];
}

export function write_affine(into: Affine, turned: Basis, shift: Vector): void {
    assert(into.length === AFFINE_FIELDS, 'the output matrix does not have 12 elements');
    assert(turned.length === shift.length, 'the sizes of the basis and the translation differ');

    const x = turned[0];
    const y = turned[1];
    const z = turned[2];
    into[0] = x[0];
    into[1] = y[0];
    into[2] = z[0];
    into[3] = shift[0];
    into[4] = x[1];
    into[5] = y[1];
    into[6] = z[1];
    into[7] = shift[1];
    into[8] = x[2];
    into[9] = y[2];
    into[10] = z[2];
    into[11] = shift[2];
}
