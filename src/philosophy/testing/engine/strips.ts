import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import notes from '../sheets/strips.json';
import type { AreaName } from './moment';

export interface Need {
    readonly area: AreaName;
    readonly strips: readonly number[];
}

export interface Strip {
    readonly layer: number;
    readonly tall: number;
    readonly top: number;
}

type LandPart = 'curtain' | 'ground' | 'relief';

const NEEDS = notes.scenes as Readonly<Record<string, Need>>;

export const LAYERS = notes.layers;
export const STRIPS: readonly Strip[] = Object.freeze(notes.strips.map(read_strip));

export function find_need(scene: string): Need {
    assert(scene.length > 0, 'a scene has a name');

    const need = NEEDS[scene];
    assert(need !== undefined, `nobody knows what the scene ${scene} shows`);

    return need;
}

export function list_files({ area, strips }: Need): readonly string[] {
    assert(area.length > 0, 'an area has a name');
    assert(strips.length > 0, 'a scene shows somebody');

    return [
        'leaves',
        ...Object.values(name_land(area)),
        ...strips.flatMap((strip) => Object.values(name_strip(strip))),
    ];
}

export function name_land(area: AreaName): Readonly<Record<LandPart, string>> {
    assert(area.length > 0, 'an area has a name');

    return { curtain: `${area}-far`, ground: `${area}-ground`, relief: `${area}-ground-relief` };
}

export function name_strip(strip: number): Readonly<Record<'color' | 'relief', string>> {
    assert(strip >= 0, 'the strips are counted from zero');
    assert(strip < STRIPS.length, 'there is no such strip');

    const name = `strip-${String(strip).padStart(2, '0')}`;

    return { color: name, relief: `${name}-relief` };
}

function read_strip(numbers: readonly number[]): Strip {
    assert(numbers.length === 3, 'a strip is described by three numbers');

    return { layer: at(numbers, 0), tall: at(numbers, 2), top: at(numbers, 1) };
}
