import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { PAGES } from './content';

export interface Place {
    readonly page: number;
    readonly step: number;
}

export function find_place(id: string): Place {
    assert(!id.startsWith('#'), 'the name of a page has no mark in front');

    const page = Math.max(0, PAGES.findIndex((other) => other.id === id));
    assert(page < PAGES.length, 'there is no such page');

    return { page, step: 0 };
}

export function move_place({ page, step }: Place, stride: number): Place {
    assert(page < PAGES.length, 'there is no such page');
    assert(step >= 0, 'the steps are counted from zero');
    assert(Math.abs(stride) === 1, 'a move is one step forward or back');

    const wanted = step + stride;

    if (wanted < 0) {
        if (page === 0) return { page, step };

        return { page: page - 1, step: at(PAGES, page - 1).steps.length - 1 };
    }

    if (wanted < at(PAGES, page).steps.length) return { page, step: wanted };

    return page === PAGES.length - 1 ? { page, step } : { page: page + 1, step: 0 };
}
