import { afterAll, describe, expect, mock, test } from 'bun:test';
import {
    at,
    cross,
    distance,
    dot,
    normalize,
    scale,
    subtract,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { Drummer } from '../band/drummer';
import { TUNES, type Hit, type Tune } from '../band/groove';
import { KIT } from '../band/kit';
import { read_stroke } from '../band/strikes';
import { load_scene } from '../scenes';
import { find_rod_gap, find_rod_near, list_strains, mix_rod, read_bends, type Rod } from './arms';
import { create_library } from './fakes';
import { read_fixed, read_joint, read_tip } from './joints';
import { load_skin } from './skin';
import { find_room, pick_solid, read_places } from './solid';
import { play_run } from './stage';
import type { Side } from '../engine/figure';
import address from '../band/drummer.bin?url';
import layout from '../band/drummer.json';

const CLICKS = at(TUNES, 0);
const DRUMS = Object.freeze({ floor: 4, snare: 1.35, tom: 2.2 });
const FINGERS = Object.freeze([0, 1, 2, 3, 4]);
const HELD = 0.3;
const LONG = 60_000;
const PLATES = Object.freeze(['crash', 'hats', 'ride'] as const);
const SIDES = Object.freeze(['Left', 'Right'] as const);
const SONGS = Object.freeze([['count', 0], ['fetch', 1], ['play', 2]] as const);
const STICK = 4;
const STICK_THICK = 0.144;
const TOUCHES = 0.1;

const library = create_library();
const player = await Drummer.load(library);
const skin = await load_skin(layout, address);

afterAll(() => { mock.restore(); });

interface Seen {
    readonly high: number;
    readonly out: number;
}

function list_beats({ beats }: Tune, steps: number): readonly number[] {
    assert(beats > 0, 'the music lasts');
    assert(steps > 0, 'a beat is looked at more than once');

    return Array.from({ length: beats * steps }, (_, index) => index / steps);
}

function play(tune: Tune, beat: number): void {
    assert(tune.beats > 0, 'the music lasts');
    assert(beat >= 0, 'the music starts at zero');

    const music = { beat, energy: 1, grown: 1, light: 1, time: beat / 2 };
    player.play(music, { hands: 1, look: 0, raised: 0, tune });
}

function read_drum(name: keyof typeof KIT, place: Vector): Seen {
    assert(name.length > 0, 'a drum has a name');
    assert(place.length === 3, 'a place is somewhere');

    const { axis, size, top } = KIT[name];
    const up: Vector = [at(axis, 0), at(axis, 1), at(axis, 2)];
    const off = subtract(place, [at(top, 0), at(top, 1), at(top, 2)]);
    const high = dot(off, up);

    return { high, out: distance(off, scale(up, high)) / size };
}

function read_hits(tune: Tune, side: Side): readonly Hit[] {
    assert(tune.beats > 0, 'the music lasts');
    assert(side.length > 0, 'a hand is left or right');

    return side === 'Left' ? tune.left : tune.right;
}

function read_stick(side: Side): Rod {
    assert(side.length > 0, 'a hand is left or right');

    const name = `stick_${side}`;

    return [read_fixed(player.cast, name, [0, 0, 0]), read_fixed(player.cast, name, [STICK, 0, 0])];
}

function read_turn(one: Rod, other: Rod): number {
    assert(distance(...one) > 0, 'a stick has a length');
    assert(distance(...other) > 0, 'a stick has a length');

    const [along, across] = [subtract(one[1], one[0]), subtract(other[1], other[0])];
    const gap = subtract(other[0], one[0]);
    const apart = cross(along, across);
    const wide = dot(apart, apart);
    const shares = [dot(cross(gap, across), apart) / wide, dot(cross(gap, along), apart) / wide];
    const crossed = shares.every((share) => share > 0 && share < 1);

    return crossed ? Math.sign(dot(gap, apart)) : 0;
}

describe.each(SONGS)('while he plays the %s', (_, song) => {
    const tune = at(TUNES, song);

    test.each(SIDES)('the %s arm bends only the way an arm can', (side) => {
        const strains = list_beats(tune, 24).flatMap((beat) => {
            play(tune, beat);

            return list_strains(read_bends(player.cast, '', side));
        });

        expect(strains).toEqual([]);
    });

    test.each(SIDES)('the %s fingers stay closed around the stick', (side) => {
        for (const beat of list_beats(tune, 8)) {
            play(tune, beat);
            const stick = read_stick(side);

            for (const finger of FINGERS) {
                const tip = read_tip(player.cast, '', side, finger);
                expect(find_rod_near(stick, tip)).toBeLessThan(HELD);
            }

            const middle = mix_rod(stick, 0.35);
            const [thumb, index] = [
                subtract(read_tip(player.cast, '', side, 0), middle),
                subtract(read_joint(player.cast, '', `${side}Finger22`), middle),
            ].map((off) => {
                const along = normalize(subtract(stick[1], stick[0]));

                return subtract(off, scale(along, dot(off, along)));
            });
            assert(thumb !== undefined, 'a hand has a thumb');
            assert(index !== undefined, 'a hand has an index finger');

            expect(dot(thumb, index)).toBeLessThan(0);
        }
    });

    test('no stick goes through a drum or a cymbal', () => {
        const before = new Map<string, number>();

        for (const beat of list_beats(tune, 48)) {
            play(tune, beat);

            for (const side of SIDES) {
                const stick = read_stick(side);

                for (let share = 0.3; share <= 1; share += 0.05) {
                    const place = mix_rod(stick, Math.min(1, share));

                    for (const [name, tall] of Object.entries(DRUMS)) {
                        const { high, out } = read_drum(name as keyof typeof DRUMS, place);
                        const inside = out < 0.96 && high < -TOUCHES && high > -tall;
                        expect([side, name, beat, inside]).toEqual([side, name, beat, false]);
                    }

                    for (const name of PLATES) {
                        const { high, out } = read_drum(name, place);
                        const key = `${side} ${name} ${share.toFixed(2)}`;
                        const through = (before.get(key) ?? high) * high < 0 && out < 0.95;
                        expect([key, beat, through]).toEqual([key, beat, false]);
                        before.set(key, high);
                    }
                }
            }
        }
    }, LONG);

    test('the sticks never pass through each other', () => {
        let before = 0;

        for (const beat of list_beats(tune, 60)) {
            play(tune, beat);
            const turn = read_turn(read_stick('Left'), read_stick('Right'));
            expect([beat, before * turn < 0]).toEqual([beat, false]);
            before = turn;
        }
    }, LONG);
});

describe.each([['fetch', 1], ['play', 2]] as const)('every hit of the %s', (_, song) => {
    const tune = at(TUNES, song);

    test.each(SIDES)('comes down on its drum on the beat with the %s hand', (side) => {
        for (const { beat, place } of read_hits(tune, side)) {
            assert(place !== 'click', 'nobody counts while the music plays');
            play(tune, (beat + tune.beats - 0.12) % tune.beats);
            const above = read_drum(place, read_stick(side)[1]).high;
            play(tune, beat);
            const stick = read_stick(side);
            const spots = place === 'crash'
                ? [0.8, 0.84, 0.88, 0.92].map((share) => read_drum(place, mix_rod(stick, share)))
                : [read_drum(place, stick[1])];
            const { high, out } = spots.reduce((one, other) => (
                Math.abs(other.high) < Math.abs(one.high) ? other : one
            ));

            expect(Math.abs(high)).toBeLessThan(TOUCHES);
            expect(out).toBeLessThan(place === 'crash' ? 1.04 : 0.9);
            expect(above).toBeGreaterThan(read_drum(place, stick[1]).high + 0.3);
        }
    });
});

describe('the count before the song', () => {
    test('the sticks touch on every beat', () => {
        for (const { beat } of CLICKS.right) {
            play(CLICKS, beat);
            const gap = find_rod_gap(read_stick('Left'), read_stick('Right'));

            expect(Math.abs(gap - STICK_THICK)).toBeLessThan(0.02);
        }
    });

    test('the sticks part between two beats', () => {
        for (const { beat } of CLICKS.right.slice(1)) {
            play(CLICKS, beat - 0.5);

            expect(find_rod_gap(read_stick('Left'), read_stick('Right'))).toBeGreaterThan(0.6);
        }
    });
});

describe.each([[0, 16], [1, 14], [2, 9]])('on step %d of his page', (step, seconds) => {
    test('neither arm is ever strained', async () => {
        const scene = await load_scene('static-memory-allocation', library);
        const strains: string[] = [];

        play_run(scene, { frame: 1 / 30, seconds, started: 0, step }, ({ casts }) => {
            const cast = casts.find(({ layout: { bones } }) => bones.includes('stick_Left'));
            assert(cast !== undefined, 'the drummer is on stage');

            for (const side of SIDES) strains.push(...list_strains(read_bends(cast, '', side)));
        });

        expect(strains).toEqual([]);
    }, LONG);
});

describe('the kit', () => {
    const parts = [
        'crash',
        'floor',
        'kick',
        'ride',
        'snare',
        'stem_crash',
        'stem_hats',
        'stem_ride',
        'stool',
    ] as const;

    test('nothing cuts into anything else', () => {
        play(at(TUNES, 2), 0.5);
        const places = read_places(player.cast, skin);
        const tom = pick_solid(skin, places, (lead, place) => (
            lead === 'tom' && Math.abs(read_drum('tom', place).high + 1.1) < 1.2
        ));
        const solids = new Map([
            ...parts.map((name) => (
                [name, pick_solid(skin, places, (lead) => lead === name)] as const
            )),
            ['tom', tom] as const,
        ]);

        for (const [name, one] of solids) {
            for (const [other, two] of solids) {
                if (name >= other) continue;
                if (other === `stem_${name}`) continue;

                expect([name, other, find_room(one, two, 0.3) > TOUCHES]).toEqual([
                    name,
                    other,
                    true,
                ]);
            }
        }
    }, LONG);
});

describe('a stroke', () => {
    const hit = { beat: 0, hard: 1, place: 'snare' } as const;

    test('starts and ends on the drum', () => {
        for (const share of [0, 1]) {
            const { bent, lift, tipped } = read_stroke({ from: hit, gap: 1, share, to: hit }, 2);

            expect(bent).toBeCloseTo(0, 6);
            expect(lift).toBeCloseTo(0, 6);
            expect(tipped).toBeCloseTo(0, 6);
        }
    });

    test('is refused outside the time between two hits', () => {
        for (const share of [-0.1, 1.1, Number.NaN]) {
            expect(() => read_stroke({ from: hit, gap: 1, share, to: hit }, 2)).toThrow();
        }

        expect(() => read_stroke({ from: hit, gap: 0, share: 0.5, to: hit }, 2)).toThrow();
        expect(() => read_stroke({ from: hit, gap: 1, share: 0.5, to: hit }, -1)).toThrow();
    });
});
