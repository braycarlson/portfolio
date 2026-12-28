import type { Pair, Vector } from '@/philosophy/engine/vector';
import type { SheetName } from './sheets';
import type { Camera } from './view';

export type AreaName = 'caves' | 'forest' | 'mountains' | 'town';
export type Four = readonly [number, number, number, number];

export interface Beam {
    readonly place: Vector;
    readonly seed: number;
    readonly strands: number;
    readonly strength: number;
    readonly tall: number;
    readonly wide: number;
}

export interface Contact {
    readonly place: Pair;
    readonly share: number;
    readonly wide: number;
}

export interface Halo {
    readonly place: Vector;
    readonly power: number;
    readonly size: number;
    readonly tint: Vector;
}

export interface Lamp {
    readonly place: Vector;
    readonly reach: number;
    readonly tint: Vector;
}

export interface Mood {
    readonly beam: Four;
    readonly bloom: number;
    readonly calm: Pair;
    readonly dapple: Four;
    readonly exposure: number;
    readonly far: Four;
    readonly fog: Four;
    readonly fog_reach: Four;
    readonly glow: Vector;
    readonly lamp: number;
    readonly mist: Four;
    readonly quiet: Pair;
    readonly rich: number;
    readonly shadow: Vector;
    readonly sky: Vector;
    readonly soil: Vector;
    readonly sun: Vector;
    readonly sun_tint: Vector;
    readonly vignette: number;
}

export interface Motes {
    readonly count: number;
    readonly drift?: Vector;
    readonly high: Vector;
    readonly long?: number;
    readonly low: Vector;
    readonly seed: number;
    readonly size: number;
    readonly speed: number;
    readonly tint: Four;
    readonly twinkle: number;
}

export interface Sprite {
    readonly ahead?: number;
    readonly cast?: number;
    readonly flip?: boolean;
    readonly frame: number;
    readonly glow?: number;
    readonly lies?: boolean;
    readonly lit?: number;
    readonly place: Vector;
    readonly reflection?: boolean;
    readonly sheet: SheetName;
    readonly size?: number;
    readonly sway?: number;
}

export interface Trail {
    readonly dashed?: boolean;
    readonly points: readonly Pair[];
    readonly power: number;
    readonly tint: Vector;
    readonly wide: number;
}

export interface Water {
    readonly back?: number;
    readonly canal?: Pair;
    readonly clear: number;
    readonly deep: Vector;
    readonly front?: number;
    readonly low?: number;
    readonly shine: number;
    readonly waves: number;
}

export interface Moment {
    readonly area: AreaName;
    readonly beams: readonly Beam[];
    readonly camera: Camera;
    readonly contacts: readonly Contact[];
    readonly halos: readonly Halo[];
    readonly lamps: readonly Lamp[];
    readonly lane: number;
    readonly mood: Mood;
    readonly motes: readonly Motes[];
    readonly set: readonly Sprite[];
    readonly sharp: number;
    readonly sprites: readonly Sprite[];
    readonly time: number;
    readonly trails: readonly Trail[];
    readonly water: Water | null;
    readonly way: number;
}
