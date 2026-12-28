import { assert } from '@/assert';
import { count_seconds, find_span, type Role } from './actors';
import { SHEETS, type SheetName } from './sheets';

const CROUCH = 'pounce';
const LINK = 'link';

export type Shown = Pick<Role, 'clock' | 'film' | 'part'>;

export function find_link(
    sheet: SheetName,
    [from, to]: readonly [string, string],
    since: number,
): Shown | null {
    assert(sheet in SHEETS, 'nobody is drawn on this sheet');
    assert(from.length > 0, 'the film before has no name');
    assert(to.length > 0, 'a film has a name');
    assert(since >= 0, 'the film has not begun');

    const film = SHEETS[sheet].films[LINK];

    if (!film) return null;
    if (from === to) return null;

    const parts = to === CROUCH ? [`to_${to}`] : [`from_${from}`, `to_${to}`];

    let left = since;

    for (const part of parts) {
        if (!(part in (film.parts ?? {}))) continue;

        const lasts = count_seconds(film, find_span(film, part));

        if (left < lasts) return { clock: left, film: LINK, part };
        left -= lasts;
    }

    assert(left >= 0, 'the link is shown for too long');

    return null;
}
