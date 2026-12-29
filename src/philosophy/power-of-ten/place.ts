import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from './content';

export interface Place {
    readonly page: number;
    readonly step: number;
}

export function find_place(id: string): Place {
    assert(typeof id === 'string', 'the page id is not a string');

    const page = PAGES.findIndex((candidate) => candidate.id === id);

    return { page: Math.max(0, page), step: 0 };
}

export function move_place({ page, step }: Place, stride: number): Place | null {
    assert(step >= 0, 'the step index is negative');
    assert(Math.abs(stride) === 1, 'the stride is not 1 or -1');
    assert(page < PAGES.length, 'the page index is out of range');

    const wanted = step + stride;
    const beyond = PAGES[page + stride];

    if (at(PAGES, page).steps[wanted]) return { page, step: wanted };
    if (!beyond) return null;

    return { page: page + stride, step: stride > 0 ? 0 : beyond.steps.length - 1 };
}
