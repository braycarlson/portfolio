import { assert } from '@/assert';
import { clamp } from '@/philosophy/engine/easing';
import { at, type Vector } from '@/philosophy/engine/vector';
import type { Moment, Sprite } from '../engine/moment';
import { SHEETS, type SheetName } from '../engine/sheets';
import type { Now } from '../engine/watch';

const HEARD_WIDE = 1.12;
const NAMELESS = '';
const PAN_MOST = 0.7;

const ACTORS: readonly ActorName[] = Object.freeze(['angela', 'ellie', 'mamas']);
const FILMS: ReadonlyMap<SheetName, readonly (Picture | null)[]> = read_films();
const NAMES: ReadonlyMap<SheetName, readonly string[]> = read_names();

export type ActorName = 'angela' | 'ellie' | 'mamas';

export interface Acted extends Picture {
    readonly frame: number;
    readonly place: Vector;
}

export interface Seen {
    readonly acted: ReadonlyMap<ActorName, Acted>;
    readonly moment: Moment;
    readonly now: Now;
    readonly things: ReadonlyMap<SheetName, readonly Thing[]>;
}

export interface Thing {
    readonly name: string;
    readonly sprite: Sprite;
}

interface Picture {
    readonly film: string;
    readonly picture: number;
}

export function find_things({ things }: Seen, sheet: SheetName, start: string): Thing[] {
    assert(!things.has('angela'), 'she is not a thing');
    assert(sheet in SHEETS, 'nothing is drawn on this sheet');
    assert(start.length > 0, 'a thing has a name');

    return (things.get(sheet) ?? []).filter(({ name }) => name.startsWith(start));
}

export function is_near(seen: Seen, x: number): boolean {
    assert(seen.now.aspect > 0, 'the picture has no width');
    assert(Number.isFinite(x), 'the sound comes from nowhere');

    return Math.abs(find_side(seen, x)) <= HEARD_WIDE;
}

export function pan_to(seen: Seen, x: number): number {
    assert(seen.now.aspect > 0, 'the picture has no width');
    assert(Number.isFinite(x), 'the sound comes from nowhere');

    const pan = clamp(find_side(seen, x), -1, 1) * PAN_MOST;
    assert(Math.abs(pan) <= PAN_MOST, 'the sound comes from outside of the picture');

    return pan;
}

export function read_number(name: string): number {
    assert(name.includes('-'), `${name} has no number`);

    const number = Number(name.slice(name.lastIndexOf('-') + 1));
    assert(Number.isInteger(number), `${name} has no number`);
    assert(number >= 0, 'the pictures are counted from zero');

    return number;
}

export function read_seen(moment: Moment, now: Now): Seen {
    assert(moment.sprites.length > 0, 'nobody is there');
    assert(now.clock >= 0, 'the step has not begun');

    const acted = new Map<ActorName, Acted>();
    const things = new Map<SheetName, Thing[]>();

    for (const sprite of moment.sprites) {
        const { frame, place, sheet } = sprite;

        if (is_actor(sheet)) {
            const picture = at(FILMS.get(sheet) ?? [], frame);

            if (picture) acted.set(sheet, { ...picture, frame, place });
        } else {
            const same = things.get(sheet) ?? [];
            same.push({ name: at(NAMES.get(sheet) ?? [], frame), sprite });
            things.set(sheet, same);
        }
    }

    return { acted, moment, now, things };
}

function find_side({ moment, now }: Seen, x: number): number {
    assert(moment.camera.tall > 0, 'the picture has no height');
    assert(now.aspect > 0, 'the picture has no width');
    assert(Number.isFinite(x), 'the sound comes from nowhere');

    const { focus, tall } = moment.camera;
    const side = (x - focus[0]) / (tall * now.aspect / 2) + now.left;
    assert(Number.isFinite(side), 'the picture is nowhere');

    return side;
}

function is_actor(sheet: SheetName): sheet is ActorName {
    assert(sheet in SHEETS, 'nothing is drawn on this sheet');
    assert(ACTORS.length > 0, 'nobody was ever drawn');

    const actors: readonly SheetName[] = ACTORS;

    return actors.includes(sheet);
}

function read_films(): ReadonlyMap<SheetName, readonly (Picture | null)[]> {
    assert(ACTORS.length > 0, 'nobody was ever drawn');

    return new Map(ACTORS.map((actor) => {
        const pictures: (Picture | null)[] = SHEETS[actor].frames.map(() => null);

        for (const [film, { frames }] of Object.entries(SHEETS[actor].films)) {
            for (const [picture, frame] of frames.entries()) {
                assert(frame < pictures.length, `${film} shows a picture nobody drew`);
                pictures[frame] ??= { film, picture };
            }
        }

        return [actor, pictures];
    }));
}

function read_names(): ReadonlyMap<SheetName, readonly string[]> {
    const sheets = Object.keys(SHEETS) as SheetName[];
    assert(sheets.length > 0, 'nothing was ever drawn');

    return new Map(sheets.map((sheet) => {
        const names = SHEETS[sheet].frames.map(() => NAMELESS);

        for (const [name, frame] of Object.entries(SHEETS[sheet].names)) {
            assert(frame < names.length, `${name} is a picture nobody drew`);
            assert(names[frame] === NAMELESS, `${name} shares its picture with another thing`);
            names[frame] = name;
        }

        return [sheet, names];
    }));
}
