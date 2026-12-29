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
    assert(!things.has('angela'), 'the map of things contains the sheet angela');
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(start.length > 0, 'the name prefix is empty');

    return (things.get(sheet) ?? []).filter(({ name }) => name.startsWith(start));
}

export function is_near(seen: Seen, x: number): boolean {
    assert(seen.now.aspect > 0, 'the aspect ratio is not positive');
    assert(Number.isFinite(x), 'the x coordinate of the sound is not finite');

    return Math.abs(find_side(seen, x)) <= HEARD_WIDE;
}

export function pan_to(seen: Seen, x: number): number {
    assert(seen.now.aspect > 0, 'the aspect ratio is not positive');
    assert(Number.isFinite(x), 'the x coordinate of the sound is not finite');

    const pan = clamp(find_side(seen, x), -1, 1) * PAN_MOST;
    assert(Math.abs(pan) <= PAN_MOST, 'the pan exceeds the maximum');

    return pan;
}

export function read_number(name: string): number {
    assert(name.includes('-'), `the name ${name} contains no hyphen`);

    const number = Number(name.slice(name.lastIndexOf('-') + 1));
    assert(Number.isInteger(number), `the number in ${name} is not an integer`);
    assert(number >= 0, 'the number in the name is negative');

    return number;
}

export function read_seen(moment: Moment, now: Now): Seen {
    assert(moment.sprites.length > 0, 'the list of sprites is empty');
    assert(now.clock >= 0, 'the step time is negative');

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
    assert(moment.camera.tall > 0, 'the view height of the camera is not positive');
    assert(now.aspect > 0, 'the aspect ratio is not positive');
    assert(Number.isFinite(x), 'the x coordinate of the sound is not finite');

    const { focus, tall } = moment.camera;
    const side = (x - focus[0]) / (tall * now.aspect / 2) + now.left;
    assert(Number.isFinite(side), 'the screen position of the sound is not finite');

    return side;
}

function is_actor(sheet: SheetName): sheet is ActorName {
    assert(sheet in SHEETS, 'the sprite sheet does not exist');
    assert(ACTORS.length > 0, 'the list of actors is empty');

    const actors: readonly SheetName[] = ACTORS;

    return actors.includes(sheet);
}

function read_films(): ReadonlyMap<SheetName, readonly (Picture | null)[]> {
    assert(ACTORS.length > 0, 'the list of actors is empty');

    return new Map(ACTORS.map((actor) => {
        const pictures: (Picture | null)[] = SHEETS[actor].frames.map(() => null);

        for (const [film, { frames }] of Object.entries(SHEETS[actor].films)) {
            for (const [picture, frame] of frames.entries()) {
                assert(frame < pictures.length, `a frame of the film ${film} is out of range`);
                pictures[frame] ??= { film, picture };
            }
        }

        return [actor, pictures];
    }));
}

function read_names(): ReadonlyMap<SheetName, readonly string[]> {
    const sheets = Object.keys(SHEETS) as SheetName[];
    assert(sheets.length > 0, 'the list of sprite sheets is empty');

    return new Map(sheets.map((sheet) => {
        const names = SHEETS[sheet].frames.map(() => NAMELESS);

        for (const [name, frame] of Object.entries(SHEETS[sheet].names)) {
            assert(frame < names.length, `the frame of ${name} is out of range`);
            assert(names[frame] === NAMELESS, `the frame of ${name} already has a name`);
            names[frame] = name;
        }

        return [sheet, names];
    }));
}
