import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import { add, at, type Vector } from '@/philosophy/engine/vector';
import { MARKS, type Tab } from './tab';
import layout from './cast.json';

const GATE = 4;
const LIFTED = 0.34;

type Place = Pick<Tab, 'mark' | 'moved' | 'stroke'>;

export function read_chalk({ mark, moved, stroke }: Place): Vector {
    assert(mark < MARKS, 'the board has no room for so many marks');
    assert(moved >= 0, 'the chalk only moves on');
    assert(stroke >= 0, 'a mark is never shorter than nothing');

    if (moved === 0) return read_mark(mark, stroke);

    const lifted = LIFTED * Math.sin(Math.PI * moved) ** 2;
    const between = mix_vector(read_mark(mark, 1), read_mark(mark + 1, 0), smooth(0, 1, moved));

    return add(between, [0, 0, lifted]);
}

export function read_mark(index: number, share: number): Vector {
    assert(index < MARKS, 'the board has no room for so many marks');
    assert(Number.isFinite(share), 'a mark is followed by a share');

    const [x = 0, kind = 0] = at(layout.marks, index);
    const { high, low, z } = layout.board;

    if (kind === GATE) {
        return [x - 0.17 + 1.09 * share, mix(low + 0.28, high - 0.22, share), z + 0.02];
    }

    return [x + 0.05 * Math.sin(index * 5) * (1 - share), mix(high, low, share), z];
}
