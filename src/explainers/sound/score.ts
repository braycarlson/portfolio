import { clamp } from '@/explainers/engine/easing';
import { assert } from '@/utils/assert';
import { find_note } from './tuning';
import type { Cue, CueKind } from '@/explainers/engine/cues';
import type { SoundName } from './catalog';

const BOWL_FORCE = 1.2;
const FORCE_MOST = 2;
const LAP_FORCE = 0.5;
const WORN_FLAT = 0.03;

export interface Part {
    readonly gain: number;
    readonly index?: number;
    readonly name: SoundName;
    readonly rate?: number;
}

export interface Row {
    readonly total: number;
    readonly tune: number;
}

type Arranger = (cue: Cue, row: Row) => readonly Part[];

function lap_of(force: number, gain: number): readonly Part[] {
    assert(force >= 0, 'nothing hits with less than no force');
    assert(gain > 0, 'the water can be heard');

    if (force < LAP_FORCE) return [];

    return [{ gain: gain * force ** 0.8, name: 'lap' }];
}

function play_ball({ force }: Cue): readonly Part[] {
    assert(force > 0, 'two balls touch with some force');

    return [{ gain: force, name: 'touch' }];
}

function play_bowl({ force }: Cue): readonly Part[] {
    assert(force >= 0, 'nothing lands with less than no force');

    if (force < BOWL_FORCE) return [{ gain: force ** 0.8, name: 'chime' }];

    return [{ gain: clamp(force / 2, 0.6, 1.2), name: 'bowl' }];
}

function play_close({ force }: Cue): readonly Part[] {
    assert(force > 0, 'the water closes with some force');

    return [{ gain: 0.85 * force ** 0.5, name: 'close', rate: rate_for(force) }];
}

function play_crack({ force }: Cue): readonly Part[] {
    assert(force > 0, 'a stone cracks with some force');

    const wide = Math.min(1, force);

    return [{ gain: 0.5 + 0.6 * wide, name: 'crack', rate: 1.15 - 0.35 * wide }];
}

function play_cube({ force }: Cue): readonly Part[] {
    assert(force >= 0, 'nothing lands with less than no force');

    return [
        { gain: force ** 0.6, name: 'thud' },
        { gain: 0.5 * force, name: 'tock', rate: 0.8 },
        ...lap_of(force, 1.3),
    ];
}

function play_deck({ force }: Cue): readonly Part[] {
    assert(force >= 0, 'nothing lands with less than no force');

    return [{ gain: force ** 0.6, name: 'deck' }, ...lap_of(force, 0.9)];
}

function play_drop({ force }: Cue): readonly Part[] {
    assert(force > 0, 'a drop has a size');

    const size = clamp(force, 0.2, 1.6);

    return [{ gain: size ** 1.3, name: 'drop', rate: 1.25 - 0.35 * size }];
}

function play_jam({ force }: Cue): readonly Part[] {
    assert(force > 0, 'a cube jams with some force');

    return [{ gain: force, name: 'jam' }];
}

function play_mirror({ force }: Cue): readonly Part[] {
    assert(force > 0, 'a mirror is hit with some force');

    return [{ gain: force, name: 'knock' }];
}

function play_plunge({ force }: Cue): readonly Part[] {
    assert(force > 0, 'whatever falls has some force');

    return [{ gain: 0.9 * Math.max(0.1, force) ** 0.6, name: 'plunge', rate: rate_for(force) }];
}

function play_rise({ force }: Cue): readonly Part[] {
    assert(force > 0, 'whatever comes up has some force');

    return [{ gain: clamp(force, 0.2, 1.5) ** 0.7, name: 'rise' }];
}

function play_shard({ force }: Cue): readonly Part[] {
    assert(force > 0, 'a piece of glass lands with some force');

    return [{ gain: clamp(4 * force, 0.4, 1.5), name: 'shard' }];
}

function play_shatter({ force }: Cue): readonly Part[] {
    assert(force > 0, 'glass breaks with some force');

    return [{ gain: force, name: 'shatter' }];
}

function play_snap({ force }: Cue): readonly Part[] {
    assert(force > 0, 'a stone breaks with some force');

    return [{ gain: force, name: 'snap' }];
}

function play_spurt({ force }: Cue): readonly Part[] {
    assert(force > 0, 'water jumps up with some force');

    return [{ gain: 1.4 * force, name: 'drop', rate: 0.5 }];
}

function play_stir({ force }: Cue): readonly Part[] {
    assert(force > 0, 'a hand moves the water with some force');

    return [{ gain: 0.6 * force, name: 'lap', rate: 1.15 }];
}

function play_stone({ force, stone, worn }: Cue, { total, tune }: Row): readonly Part[] {
    assert(force >= 0, 'nothing lands with less than no force');
    assert(stone !== null, 'only a stone sounds like a stone');
    assert(worn >= 0, 'a stone can not be better than whole');
    assert(total > 0, 'a path has at least one stone');
    assert(tune >= 0, 'the tunes are counted from zero');

    const dull = clamp(worn, 0, 1);

    return [
        {
            gain: force ** 0.6 * (1 - 0.72 * dull),
            index: find_note(stone, total, tune),
            name: 'note',
            rate: 1 - WORN_FLAT * dull,
        },
        { gain: 0.7 * force ** 1.2 * (1 + 0.8 * dull), name: 'tock' },
        ...lap_of(force, 0.8),
    ];
}

function rate_for(force: number): number {
    assert(force > 0, 'only what has some force can be heard');

    const rate = clamp(force ** -0.2, 0.85, 1.4);
    assert(rate > 0, 'nothing sounds backwards');

    return rate;
}

const ARRANGERS: Readonly<Record<CueKind, Arranger>> = Object.freeze({
    ball: play_ball,
    bowl: play_bowl,
    close: play_close,
    crack: play_crack,
    cube: play_cube,
    deck: play_deck,
    drop: play_drop,
    jam: play_jam,
    mirror: play_mirror,
    plunge: play_plunge,
    rise: play_rise,
    shard: play_shard,
    shatter: play_shatter,
    snap: play_snap,
    spurt: play_spurt,
    stir: play_stir,
    stone: play_stone,
});

export function arrange(cue: Cue, row: Row): readonly Part[] {
    assert(cue.kind in ARRANGERS, 'nobody knows how that sounds');
    assert(row.total > 0, 'a path has at least one stone');

    const force = Math.min(cue.force, FORCE_MOST);
    const parts = ARRANGERS[cue.kind]({ ...cue, force }, row);
    assert(parts.every(({ gain }) => Number.isFinite(gain)), 'a part is out of range');

    return parts;
}
