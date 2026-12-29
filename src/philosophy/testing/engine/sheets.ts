import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import { STRIPS } from './strips';
import angela from '../sheets/angela.json';
import bridge from '../sheets/bridge.json';
import caves from '../sheets/caves.json';
import clock from '../sheets/clock.json';
import common from '../sheets/common.json';
import ellie from '../sheets/ellie.json';
import forest from '../sheets/forest.json';
import mamas from '../sheets/mamas.json';
import mountains from '../sheets/mountains.json';
import props from '../sheets/props.json';
import spill from '../sheets/spill.json';
import storm from '../sheets/storm.json';
import town from '../sheets/town.json';

export interface Film {
    readonly faces?: readonly (readonly number[])[];
    readonly feet?: readonly (readonly (readonly number[])[])[];
    readonly frames: readonly number[];
    readonly lamp?: readonly (readonly number[])[];
    readonly parts?: Readonly<Record<string, readonly number[]>>;
    readonly rest?: readonly number[];
    readonly seconds: readonly number[];
    readonly stride: number;
    readonly travel?: readonly number[];
}

export interface Frame {
    readonly cell: readonly [number, number, number, number];
    readonly left: number;
    readonly page: number;
    readonly strip: number;
    readonly top: number;
}

export interface Sheet {
    readonly faces: Faces;
    readonly films: Readonly<Record<string, Film>>;
    readonly frames: readonly Frame[];
    readonly names: Readonly<Record<string, number>>;
    readonly spots: Spots;
}

interface SheetNote {
    readonly faces?: Faces;
    readonly films?: Readonly<Record<string, Film>>;
    readonly frames: readonly (readonly number[])[];
    readonly names?: Readonly<Record<string, number>>;
    readonly spots?: Spots;
}

type Faces = Readonly<Record<string, readonly number[]>>;
type Spots = Readonly<Record<string, readonly (readonly number[])[]>>;

export type SheetName =
    | 'angela'
    | 'bridge'
    | 'caves'
    | 'clock'
    | 'common'
    | 'ellie'
    | 'forest'
    | 'mamas'
    | 'mountains'
    | 'props'
    | 'spill'
    | 'storm'
    | 'town';

const NOTES: Readonly<Record<SheetName, SheetNote>> = Object.freeze({
    angela,
    bridge,
    caves,
    clock,
    common,
    ellie,
    forest,
    mamas,
    mountains,
    props,
    spill,
    storm,
    town,
} as Record<SheetName, SheetNote>);

export const SHEETS: Readonly<Record<SheetName, Sheet>> = Object.freeze(read_sheets());

export function find_film(sheet: SheetName, name: string): Film {
    assert(name.length > 0, 'the film name is empty');

    const film = SHEETS[sheet].films[name];
    assert(film !== undefined, `the sheet ${sheet} has no film named ${name}`);

    return film;
}

export function find_spots(sheet: SheetName, name: string): readonly Pair[] {
    assert(name.length > 0, 'the frame name is empty');

    const spots = SHEETS[sheet].spots[name];
    assert(spots !== undefined, `the frame ${name} has no spots`);

    return spots.map((spot): Pair => [at(spot, 0), at(spot, 1)]);
}

export function find_thing(sheet: SheetName, name: string): number {
    assert(name.length > 0, 'the frame name is empty');

    const frame = SHEETS[sheet].names[name];
    assert(frame !== undefined, `the sheet ${sheet} has no frame named ${name}`);

    return frame;
}

function read_frame(numbers: readonly number[]): Frame {
    assert(numbers.length === 7, 'the frame does not have 7 values');

    const strip = at(numbers, 0);
    const { layer, tall, top } = at(STRIPS, strip);
    const [x, y, wide, high] = [at(numbers, 1), at(numbers, 2), at(numbers, 3), at(numbers, 4)];
    assert(y + high <= tall, 'the frame exceeds the height of the strip');

    return {
        cell: [x, top + y, wide, high],
        left: at(numbers, 5),
        page: layer,
        strip,
        top: at(numbers, 6),
    };
}

function read_sheets(): Record<SheetName, Sheet> {
    const names = Object.keys(NOTES) as SheetName[];
    assert(names.length > 0, 'the list of sheet names is empty');

    const sheets = names.map((name) => {
        const { faces = {}, films = {}, frames, names: things = {}, spots = {} } = NOTES[name];
        const read: Sheet = { faces, films, frames: frames.map(read_frame), names: things, spots };

        return [name, read] as const;
    });

    return Object.fromEntries(sheets) as Record<SheetName, Sheet>;
}
