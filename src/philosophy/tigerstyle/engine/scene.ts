import type { Pair, Vector } from '@/philosophy/engine/vector';
import type { Cast } from './cast';
import type { Ink } from './ink';
import type { Source } from './ribbon';
import type { Shot } from './view';

export interface Look {
    readonly blades: number;
    readonly cone: readonly [number, number, number, number];
    readonly fan: number;
    readonly fill: number;
    readonly floor: number;
    readonly floor_edge: Pair;
    readonly glow: number;
    readonly haze_deep: Vector;
    readonly haze_middle: Vector;
    readonly haze_pale: Vector;
    readonly lamp: Vector;
    readonly lamp_goal: Vector;
    readonly lamp_power: number;
    readonly mist_least: number;
    readonly night: Vector;
    readonly shade_angle: number;
    readonly shade_goal: Vector;
    readonly smoke_back: Vector;
    readonly smoke_front: Vector;
    readonly split: number;
    readonly tones: readonly number[];
    readonly veil: number;
}

export interface Flame {
    readonly place: Vector;
    readonly power: number;
}

export interface Glow {
    readonly halo: number;
    readonly place: Vector;
    readonly size: number;
    readonly tint: Vector;
}

export interface Load {
    readonly fixed: number;
    readonly pixels: number;
}

export interface Now {
    readonly aspect: number;
    readonly lean: Pair;
    readonly since: number;
    readonly spent: number;
    readonly started: number;
    readonly step: number;
}

export interface Picture {
    readonly casts: readonly Cast[];
    readonly clock: number;
    readonly flame?: Flame;
    readonly front: number;
    readonly glows: readonly Glow[];
    readonly haze: number;
    readonly inks: readonly Ink[];
    readonly look: Look;
    readonly passed: number;
    readonly shot: Shot;
    readonly smokes: readonly (Source | null)[];
    readonly time: number;
}

export interface Scene {
    readonly peak: Load;
    readonly start: Load;
    readonly stills: readonly number[];
    play(now: Now): Picture;
}
