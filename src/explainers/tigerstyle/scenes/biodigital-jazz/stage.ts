import { ease, mix, smooth } from '@/explainers/engine/easing';
import { add, at, VECTOR_ZERO, type Vector } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { Bassist } from '../../band/bassist';
import { Drummer } from '../../band/drummer';
import { BEAT } from '../../band/groove';
import { Pianist } from '../../band/pianist';
import { Saxophonist } from '../../band/saxophonist';
import { Trumpeter } from '../../band/trumpeter';
import { read_tones } from '../../engine/look';
import type { Cast } from '../../engine/cast';
import type { Library } from '../../engine/library';
import type { Now } from '../../engine/scene';
import type { Sounding } from './tune';

const DRUMMER = 0;
const ENTER_AHEAD = 0.9;
const ENTER_GAP = 1.1;
const GREYS = read_tones([
    'cfc8ba',
    'fff0d8',
    'ded6c6',
    'c2b8a6',
    'b3a892',
    'd8d0c2',
    'c9c1b2',
    'ff7a3c',
]);

const PALETTES = Object.freeze([
    read_tones([
        '8f7bff',
        'fff0d8',
        '27d3c3',
        'ffc53d',
        'dc9a45',
        'cfd6ff',
        'b9a8ff',
        'ff8f6e',
    ]),
    read_tones([
        '5f86ff',
        'fff1d6',
        'ff9a4a',
        'ffd2a6',
        'fff1d6',
        'fff1d6',
        'ffc53d',
        'ff7a3c',
    ]),
    read_tones([
        '27d3c3',
        'fff0d4',
        'ff5d8f',
        'ffd2a6',
        'ff8438',
        'fff0d4',
        'ffd23f',
        'ff7a3c',
    ]),
    read_tones([
        'ff4f9a',
        'ffc637',
        'ff4f9a',
        'ffcfa6',
        'ff7a34',
        '58d6c4',
        'fff6cf',
        '7a5ad0',
    ]),
    read_tones([
        'ff8a2b',
        'fff1d6',
        'ffe066',
        'ffd2a6',
        '7df0c0',
        'ff7aa8',
        '9c8bff',
        'ff4b3a',
    ]),
] as const);

interface Spot {
    readonly aside: number;
    readonly place: Vector;
    readonly turned: number;
}

const SPOTS: readonly Spot[] = Object.freeze([
    { aside: 0, place: [18.2, 1.6, -3.2], turned: -10 },
    { aside: 0, place: [6.6, 0, 3.4], turned: 6 },
    { aside: 0, place: [-2.6, 0, -10.4], turned: 72 },
    { aside: 3.4, place: [26.2, 0, 7.2], turned: -26 },
    { aside: 3.4, place: [34.2, 0, 1.6], turned: -58 },
] as const);

export type Player = Bassist | Drummer | Pianist | Saxophonist | Trumpeter;

interface Part {
    readonly aside: number;
    readonly color: number;
    readonly energy: number;
    readonly grown: number;
    readonly light: number;
}

const PART_DARK: Part = Object.freeze({ aside: 1, color: 0, energy: 0, grown: 0, light: 0 });

export class Stage {
    public readonly players: readonly Player[];
    private readonly parts: Part[];

    private constructor(players: readonly Player[]) {
        assert(players.length === SPOTS.length, 'every player has a place on the stage');

        this.players = players;
        this.parts = players.map(() => PART_DARK);
    }

    public static async load(library: Library): Promise<Stage> {
        assert(library !== null, 'the players come from the library');

        return new Stage(await Promise.all([
            Drummer.load(library),
            Bassist.load(library),
            Pianist.load(library),
            Saxophonist.load(library),
            Trumpeter.load(library),
        ]));
    }

    public get casts(): readonly Cast[] {
        return this.players.map((player) => player.cast);
    }

    public dress(): void {
        assert(this.players.length > 0, 'nobody plays');

        for (const [index, player] of this.players.entries()) {
            player.cast.dye(at(PALETTES, index));
        }
    }

    public advance({ since, spent, started, step }: Now): void {
        assert(since >= 0, 'time ran backwards');
        assert(spent >= 0, 'time ran backwards');
        assert(started >= 0, 'the scene never opened');
        assert(step >= 0, 'the steps are counted from zero');

        for (let index = 0; index < this.parts.length; index += 1) {
            const part = at(this.parts, index);
            const alone = index === DRUMMER;
            const enters = step === 0 ? started > 0.4 && alone : since > read_entry(index);
            const plays = enters || (step === 2);
            const colored = step > 0 && plays;
            const near = step === 1 ? since > read_entry(index) - ENTER_AHEAD : step === 2;
            this.parts[index] = {
                aside: ease(part.aside, near ? 0 : 1, 3, spent),
                color: ease(part.color, colored ? 1 : 0, 2.6, spent),
                energy: ease(part.energy, plays ? 1 : 0, 3, spent),
                grown: Math.min(1, Math.max(0, part.grown + (plays ? spent / 1.1 : -spent / 0.5))),
                light: ease(part.light, plays ? 1 : 0, 4, spent),
            };
        }
    }

    public play(time: number, lit: number): void {
        assert(time >= 0, 'the music starts at zero');
        assert(lit >= 0, 'nothing is darker than dark');

        for (const [index, player] of this.players.entries()) {
            const { aside, color, energy, grown, light } = at(this.parts, index);
            const spot = at(SPOTS, index);
            const tones = at(PALETTES, index);
            player.cast.put(add(spot.place, [spot.aside * aside, 0, 0]), spot.turned);
            player.figure.put(VECTOR_ZERO, 0);
            player.cast.dye(tones.map((tone, slot) => mix(at(GREYS, slot), tone, color)));
            player.play({
                beat: time / BEAT,
                energy,
                grown: smooth(0, 1, grown),
                light: light * lit,
                time,
            });
        }
    }

    public read_sounding(index: number): Sounding {
        assert(index >= 0, 'the players are counted from zero');

        const { color, energy } = at(this.parts, index);

        return {
            from: at(this.players, index).read_sound(),
            grown: smooth(0.35, 1, color),
            loud: energy,
        };
    }
}

export function read_entry(index: number): number {
    assert(index >= 0, 'the players are counted from zero');

    const entry = index === DRUMMER ? 0 : 0.2 + (index - 1) * ENTER_GAP;
    assert(entry >= 0, 'nobody comes in before the start');

    return entry;
}
