import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { share_letters } from './speech';

const NAME = 'unsaid';

export function can_hide(): boolean {
    return typeof CSS !== 'undefined' && 'highlights' in CSS;
}

export function hide_unsaid(lines: readonly Text[], letters: number): void {
    assert(can_hide(), 'the browser does not support the CSS Custom Highlight API');
    assert(lines.length > 0, 'the list of lines is empty');
    assert(letters >= 0, 'the number of letters is negative');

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
    assert(start >= 0, 'the start of the hidden range is negative');
    assert(start < line.length, 'the hidden range is empty, which hides the line in Safari');

    const rest = new Range();
    rest.setStart(line, start);
    rest.setEnd(line, line.length);

    return rest;
}
