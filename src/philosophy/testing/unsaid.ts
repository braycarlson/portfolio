import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { share_letters } from './speech';

const NAME = 'unsaid';

export function can_hide(): boolean {
    return typeof CSS !== 'undefined' && 'highlights' in CSS;
}

export function hide_unsaid(lines: readonly Text[], letters: number): void {
    assert(can_hide(), 'this browser shows every letter at once');
    assert(lines.length > 0, 'there is nothing to hide');
    assert(letters >= 0, 'less than nothing is said');

    const said = share_letters(lines.map(({ data }) => data), letters);
    const rests: Range[] = [];

    for (const [index, line] of lines.entries()) {
        const start = at(said, index);

        if (start < line.length) rests.push(find_rest(line, start));
    }

    if (rests.length > 0) CSS.highlights.set(NAME, new Highlight(...rests));
    else show_unsaid();
}

export function show_unsaid(): void {
    if (can_hide()) CSS.highlights.delete(NAME);
}

function find_rest(line: Text, start: number): Range {
    assert(start >= 0, 'less than nothing is said');
    assert(start < line.length, 'Safari hides the whole line when the rest is empty');

    const rest = new Range();
    rest.setStart(line, start);
    rest.setEnd(line, line.length);

    return rest;
}
