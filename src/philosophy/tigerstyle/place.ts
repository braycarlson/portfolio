import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { PAGES } from './content';

export interface Place {
    readonly page: number;
    readonly step: number;
}

export function find_place(id: string): Place {
    assert(!id.startsWith('#'), 'the page id contains a leading #');

    const page = Math.max(0, PAGES.findIndex((other) => other.id === id));
    assert(page < PAGES.length, 'the page index is out of range');

    return { page, step: 0 };
}

export function move_place({ page, step }: Place, stride: number): Place {
    assert(page < PAGES.length, 'the page index is out of range');
    assert(step >= 0, 'the step index is negative');
    assert(Math.abs(stride) === 1, 'the stride is not 1 or -1');

    const wanted = step + stride;

    if (wanted < 0) {
        if (page === 0) return { page, step };

        return { page: page - 1, step: at(PAGES, page - 1).steps.length - 1 };
    }

    if (wanted < at(PAGES, page).steps.length) return { page, step: wanted };

    return page === PAGES.length - 1 ? { page, step } : { page: page + 1, step: 0 };
}
