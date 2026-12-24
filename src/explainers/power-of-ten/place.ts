import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { PAGES } from './content';

export interface Place {
    readonly page: number;
    readonly step: number;
}

export function find_place(id: string): Place {
    assert(typeof id === 'string', 'a page is found by its id');

    const page = PAGES.findIndex((candidate) => candidate.id === id);

    return { page: Math.max(0, page), step: 0 };
}

export function move_place({ page, step }: Place, stride: number): Place | null {
    assert(step >= 0, 'the steps are counted from zero');
    assert(Math.abs(stride) === 1, 'a move is one step forward or back');
    assert(page < PAGES.length, 'there is no such page');

    const wanted = step + stride;
    const beyond = PAGES[page + stride];

    if (at(PAGES, page).steps[wanted]) return { page, step: wanted };
    if (!beyond) return null;

    return { page: page + stride, step: stride > 0 ? 0 : beyond.steps.length - 1 };
}
