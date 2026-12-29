import { assert } from '@/assert';
import { at, type Vector } from '@/philosophy/engine/vector';
import type { Contact, Sprite } from './moment';
import { find_film, find_thing, SHEETS, type Film, type SheetName } from './sheets';

const AHEAD = 0.5;
const FACE_AHEAD = 0.25;
const BODY_MORE = 13;
const BODY_SHARE = 0.66;
const SHADE_DEEP = 0.86;
const SHADES = Object.freeze({ first: 6, most: 13, step: 4 });
const WIDTH_MORE = 1.15;

export interface Role {
    readonly clock: number;
    readonly deck?: Span;
    readonly film: string;
    readonly flip?: boolean;
    readonly glow?: number;
    readonly ledge?: boolean;
    readonly lit?: number;
    readonly look?: string;
    readonly part?: string;
    readonly place: Vector;
    readonly sheet: SheetName;
    readonly stays?: boolean;
}

export type Span = readonly [number, number];

type Feet = readonly (readonly number[])[];
type Shade = 'body' | 'foot' | 'ledge';

interface Played {
    readonly contacts: readonly Contact[];
    readonly face: readonly Sprite[];
    readonly lamp: Vector | null;
    readonly shades: readonly Sprite[];
    readonly sprite: Sprite;
}

export function count_seconds(film: Film, [from, to]: Span): number {
    assert(from >= 0, 'the start of the frame range is negative');
    assert(to <= film.seconds.length, 'the end of the frame range is out of bounds');

    return film.seconds.slice(from, to).reduce((sum, seconds) => sum + seconds, 0);
}

export function find_picture(film: Film, clock: number, [from, to]: Span, stays: boolean): number {
    assert(from < to, 'the frame range is empty');
    assert(to <= film.seconds.length, 'the end of the frame range is out of bounds');
    assert(clock >= 0, 'the film time is negative');

    let left = stays ? clock : clock % count_seconds(film, [from, to]);
    let picture = from;

    for (; picture < to - 1; picture += 1) {
        left -= at(film.seconds, picture);

        if (left < 0) break;
    }

    assert(picture < to, 'the frame index is out of range');

    return picture;
}

function cover(feet: Feet): Feet {
    assert(feet.every((foot) => foot.length === 3), 'a foot does not have 3 values');

    if (feet.length === 0) return [];

    const from = Math.min(...feet.map((foot) => at(foot, 0)));
    const to = Math.max(...feet.map((foot) => at(foot, 0)));
    const share = Math.max(...feet.map((foot) => at(foot, 2)));
    assert(from <= to, 'the minimum foot position is greater than the maximum');

    return [[(from + to) / 2, (to - from) / 2 + BODY_MORE, share * BODY_SHARE]];
}

function find_shade(index: number, ledge: boolean): Shade {
    assert(index >= 0, 'the shadow index is negative');
    assert(Number.isInteger(index), 'the shadow index is not an integer');

    if (ledge) return 'ledge';
    return index === 0 ? 'body' : 'foot';
}

export function find_speed(sheet: SheetName, name: string): number {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(name.length > 0, 'the film name is empty');

    const film = find_film(sheet, name);
    const speed = film.stride / count_seconds(film, [0, film.seconds.length]);
    assert(speed > 0, 'the movement speed of the film is not positive');

    return speed;
}

export function find_span({ parts = {}, seconds }: Film, part?: string): Span {
    assert(Object.values(parts).every((one) => one.length === 2), 'a part does not have 2 values');
    assert(seconds.length > 0, 'the film has no frame durations');
    assert(part !== '', 'the part name is empty');

    if (part === undefined) return [0, seconds.length];

    const span = parts[part];
    assert(span !== undefined, `the film has no part named ${part}`);

    const [from, to] = [at(span, 0), at(span, 1)];
    assert(from < to, 'the frame range is empty');
    assert(to <= seconds.length, 'the end of the frame range is out of bounds');

    return [from, to];
}

function find_spot([x, y, z]: Vector, side: number, spot: readonly number[]): Vector {
    assert(Number.isFinite(x + y + z), 'the position of the actor is not finite');
    assert(Math.abs(side) === 1, 'the flip factor is not 1 or -1');
    assert(spot.length === 2, 'the spot does not have 2 coordinates');

    return [x + at(spot, 0) * side, y + at(spot, 1), z];
}

export function play(role: Role): Played {
    assert(role.film.length > 0, 'the film name is empty');
    assert(role.clock >= 0, 'the film time is negative');

    const { clock, deck, flip = false, glow = 0, ledge = false, lit = 1, place, sheet } = role;
    const film = find_film(sheet, role.film);
    const span = find_span(film, role.part);
    const picture = find_picture(film, clock, span, role.stays ?? false);
    const feet = film.feet?.[picture] ?? [];
    const flame = film.lamp?.[picture];
    const side = flip ? -1 : 1;

    const contacts = [...cover(feet), ...feet].map((foot): Contact => ({
        place: [place[0] + at(foot, 0) * side, place[2]],
        share: at(foot, 2) * SHADE_DEEP,
        wide: at(foot, 1) * WIDTH_MORE,
    }));

    const raised = contacts.map(({ place: [x] }) => {
        if (place[1] > 0) return true;
        if (!deck) return false;
        return x > deck[0] && x < deck[1];
    });

    return {
        contacts: contacts.filter((_, index) => !raised[index]),
        face: put_on(role, film.faces?.[picture] ?? []),
        lamp: flame ? find_spot(place, side, flame) : null,
        shades: contacts.flatMap((contact, index) => (
            raised[index] ? [darken(contact, place[1], find_shade(index, ledge))] : []
        )),
        sprite: { flip, frame: at(film.frames, picture), glow, lit, place, sheet },
    };
}

export function darken({ place, wide }: Contact, high: number, shade: Shade): Sprite {
    assert(high >= 0, 'the height of the shadow above the ground is negative');
    assert(place.every(Number.isFinite), 'the position of the shadow is not finite');
    assert(wide > 0, 'the width of the shadow is not positive');
    assert(shade.length > 0, 'the shadow kind is empty');

    const { first, most, step } = SHADES;
    const size = Math.min(Math.max(Math.round((wide - first) / step), 0), most);

    return {
        ahead: AHEAD,
        cast: 0,
        frame: find_thing('common', `shade-${shade}-${size}`),
        place: [place[0], high, place[1] - AHEAD * 2],
        sheet: 'common',
    };
}

function put_on(role: Role, head: readonly number[]): Sprite[] {
    assert(role.place.every(Number.isFinite), 'the position of the actor is not finite');
    assert(head.length === 0 || head.length === 3, 'the head does not have 0 or 3 values');

    const { flip = false, lit = 1, look = '', place, sheet } = role;

    if (look.length === 0) return [];
    if (head.length === 0) return [];
    assert(!flip, 'the role sets both flip and look');

    const names = SHEETS[sheet].faces[look];
    assert(names !== undefined, `the sprite sheet has no faces for the look ${look}`);

    const frame = at(names, at(head, 2));

    if (frame < 0) return [];

    const [x, y, z] = [place[0] + at(head, 0), place[1] + at(head, 1), place[2]];
    const face = { cast: 0, frame, lit, sheet };

    return [
        { ...face, ahead: FACE_AHEAD, place: [x, y, z] },
        { ...face, place: [x, y, z + FACE_AHEAD], reflection: true },
    ];
}

export function walk_clock(sheet: SheetName, name: string, way: number): number {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(name.length > 0, 'the film name is empty');
    assert(way >= 0, 'the distance is negative');

    const film = find_film(sheet, name);
    assert(film.stride > 0, 'the stride of the film is not positive');

    return way / film.stride * count_seconds(film, [0, film.seconds.length]);
}
