import { assert } from '@/assert';
import { mix } from '@/philosophy/engine/easing';
import { at, scale } from '@/philosophy/engine/vector';
import type {
    AreaName,
    Beam,
    Contact,
    Halo,
    Lamp,
    Moment,
    Mood,
    Motes,
    Sprite,
    Trail,
    Water,
} from './moment';
import { find_need } from './moods';
import type { Camera } from './view';

const OUT = -1;
const PARTS_MOST = 400;
const SHARP = -100;

export const LAMPS_MOST = 8;

export interface Part {
    readonly beams?: readonly Beam[];
    readonly carried?: boolean;
    readonly contacts?: readonly Contact[];
    readonly halos?: readonly Halo[];
    readonly lamps?: readonly Lamp[];
    readonly motes?: readonly Motes[];
    readonly sprites?: readonly Sprite[];
    readonly trails?: readonly Trail[];
}

interface Composition {
    readonly area: AreaName;
    readonly camera: Camera;
    readonly lane?: number;
    readonly mood: Mood;
    readonly parts: readonly Part[];
    readonly set: readonly Sprite[];
    readonly sharp?: number;
    readonly time: number;
    readonly water?: Water | null;
    readonly way?: number;
}

export function compose(composition: Composition): Moment {
    assert(composition.area.length > 0, 'the scene is nowhere');

    const { area, camera, lane = 0, mood, set } = composition;
    const { sharp = SHARP, time, water = null, way = 0 } = composition;
    assert(camera.tall > 0, 'the picture has no height');
    assert(Number.isFinite(lane), 'the path lies nowhere');
    assert(mood.exposure > 0, 'the picture stays black');
    assert(composition.parts.length <= PARTS_MOST, 'the scene has too many parts');
    assert(set.length > 0, 'the scene has no place');
    assert(sharp < 0, 'the path itself is not sharp');
    assert(time >= 0, 'time ran backwards');
    assert(way >= 0, 'they walked backwards');

    const need = find_need(mood);
    const parts = composition.parts.map((part) => (part.carried ? dim(part, need) : part));
    const halos = parts.flatMap((part) => part.halos ?? []);
    const lamps = pick_lamps(parts.flatMap((part) => part.lamps ?? []), camera.focus[0]);

    return {
        area,
        beams: parts.flatMap(({ beams = [] }) => beams),
        camera,
        contacts: parts.flatMap(({ contacts = [] }) => contacts),
        halos: halos.map((halo) => ({ ...halo, power: halo.power * mood.lamp })),
        lamps: lamps.map((lamp) => ({ ...lamp, tint: scale(lamp.tint, mood.lamp) })),
        lane,
        mood,
        motes: parts.flatMap(({ motes = [] }) => motes),
        set,
        sharp,
        sprites: parts.flatMap(({ sprites = [] }) => sprites),
        time,
        trails: parts.flatMap(({ trails = [] }) => trails),
        water,
        way,
    };
}

function dim(part: Part, need: number): Part {
    assert(part.carried === true, 'only her own lantern goes out');
    assert(need >= 0, 'her lantern takes light away');
    assert(need <= 1, 'her lantern burns too bright');

    const { halos = [], lamps = [], sprites = [] } = part;
    const burns = need > 0;

    return {
        ...part,
        halos: burns ? halos.map((halo) => ({ ...halo, power: halo.power * need })) : [],
        lamps: burns ? lamps.map((lamp) => ({ ...lamp, tint: scale(lamp.tint, need) })) : [],
        sprites: sprites.map((sprite) => (
            sprite.glow ? { ...sprite, glow: mix(OUT, sprite.glow, need) } : sprite
        )),
    };
}

function pick_lamps(lamps: readonly Lamp[], middle: number): readonly Lamp[] {
    assert(lamps.every(({ reach }) => reach > 0), 'a lamp reaches somewhere');
    assert(Number.isFinite(middle), 'the camera looks at nothing');

    if (lamps.length <= LAMPS_MOST) return lamps;

    const first = at(lamps, 0);

    const near = lamps.slice(1).sort((left, right) => (
        Math.abs(left.place[0] - middle) - Math.abs(right.place[0] - middle)
    ));

    return [first, ...near.slice(0, LAMPS_MOST - 1)];
}
