import { afterAll, describe, expect, mock, test } from 'bun:test';
import { assert } from '@/assert';
import {
    add,
    at,
    cross,
    distance,
    dot,
    normalize,
    scale,
    subtract,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { Drummer } from '../band/drummer';
import { TUNES, type Hit, type Tune } from '../band/groove';
import { KIT } from '../band/kit';
import { read_stroke } from '../band/strikes';
import { rotate, spin, turn } from '../engine/basis';
import { load_scene } from '../scenes';
import { find_rod_gap, find_rod_near, list_strains, mix_rod, read_bends, type Rod } from './arms';
import { create_library } from './fakes';
import { attend, list_struck, type Heard } from './heard';
import { find_within, read_fixed, read_joint, read_tip } from './joints';
import { load_skin } from './skin';
import { find_room, pick_solid, read_places } from './solid';
import { play_run, skip } from './stage';
import type { Cast } from '../engine/cast';
import type { Side } from '../engine/figure';
import type { Picture } from '../engine/scene';
import address from '../band/drummer.bin?url';
import layout from '../band/drummer.json';
import jazz from './heard/biodigital-jazz.json';
import colors from './heard/primary-colors.json';
import count from './heard/static-memory-allocation.json';

const APART = 0.3;
const BOARD_DOWN = 0.54;
const BOARD_UP = 0.93;
const CLICKS = at(TUNES, 0);
const DRUMS = Object.freeze({ floor: 4, snare: 1.35, tom: 2.2 });
const FINGERS = Object.freeze([0, 1, 2, 3, 4]);
const FRAME = 1 / 120;
const HELD = 0.3;
const LANDED = 0.2;
const LONG = 60_000;
const PADS = Object.freeze(['crash', 'floor', 'ride', 'snare', 'tom'] as const);
const PEDAL_DEEP = 0.56;
const PEDALS = Object.freeze(['hat', 'kick'] as const);
const PLATES = Object.freeze(['crash', 'hats', 'ride'] as const);
const SIDES = Object.freeze(['Left', 'Right'] as const);
const SHOE = Object.freeze(['LeftFoot', 'LeftToeBase']);
const SHOE_LEG = Object.freeze([...SHOE, 'LeftLeg', 'LeftUpLeg']);
const SONGS = Object.freeze([
    ['count', 0],
    ['fetch', 1],
    ['play', 2],
    ['answer', 3],
] as const);
const SPOTS = Object.freeze([0.8, 0.84, 0.88, 0.92]);
const STICK = 4;
const STICK_THICK = 0.144;
const STROKE_PACE = 3;
const TOUCHES = 0.1;

const HINGE: Vector = Object.freeze([
    at(layout.pedal.hinge, 0),
    at(layout.pedal.hinge, 1),
    at(layout.pedal.hinge, 2),
] as const);

const RISE = turn(spin([0, 1, 0], layout.pedal.turn), spin([1, 0, 0], -layout.pedal.slope));

const library = create_library();
const player = await Drummer.load(library);
const skin = await load_skin(layout, address);

afterAll(() => { mock.restore(); });

type Pad = typeof PADS[number];

interface Seen {
    readonly high: number;
    readonly out: number;
}

function list_beats({ beats }: Tune, steps: number): readonly number[] {
    assert(beats > 0, 'the number of beats is not positive');
    assert(steps > 0, 'the number of steps per beat is not positive');

    return Array.from({ length: beats * steps }, (_, index) => index / steps);
}

function play(tune: Tune, beat: number, tread = 1): void {
    assert(tune.beats > 0, 'the number of beats is not positive');
    assert(beat >= 0, 'the beat is negative');
    assert(tread >= 0, 'the tread is negative');

    const music = { beat, energy: 1, grown: 1, light: 1, time: beat / 2 };
    player.play(music, { hands: 1, look: 0, raised: 0, tread, tune });
}

function read_board(cast: Cast, place: Vector): Vector {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(place.length === 3, 'the position does not have 3 coordinates');

    return find_within(cast, read_fixed(cast, 'pedal_hats', add(HINGE, rotate(RISE, place))));
}

function read_drum(name: keyof typeof KIT, place: Vector): Seen {
    assert(name.length > 0, 'the drum name is empty');
    assert(place.length === 3, 'the position does not have 3 coordinates');

    const { axis, size, top } = KIT[name];
    const up: Vector = [at(axis, 0), at(axis, 1), at(axis, 2)];
    const off = subtract(place, [at(top, 0), at(top, 1), at(top, 2)]);
    const high = dot(off, up);

    return { high, out: distance(off, scale(up, high)) / size };
}

function read_hits(tune: Tune, side: Side): readonly Hit[] {
    assert(tune.beats > 0, 'the number of beats is not positive');
    assert(side.length > 0, 'the side is empty');

    return side === 'Left' ? tune.left : tune.right;
}

function find_drummer({ casts }: Picture): Cast {
    assert(casts.length > 0, 'the list of casts is empty');

    const cast = casts.find(({ layout: { bones } }) => bones.includes('stick_Left'));
    assert(cast !== undefined, 'the cast of the drummer is missing');

    return cast;
}

function find_stand_room(picture: Picture): number {
    assert(picture.casts.length > 0, 'the list of casts is empty');

    const cast = find_drummer(picture);
    const places = read_places(cast, skin);
    const leg = pick_solid(skin, places, (lead) => SHOE_LEG.includes(lead));
    const stand = pick_solid(skin, places, (lead) => lead === 'stem_hats');
    const room = find_room(leg, stand, 0.5);
    assert(room >= 0, 'the distance between the solids is negative');

    return room;
}

function read_gap(cast: Cast, side: Side, name: Pad): number {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(side.length > 0, 'the side is empty');
    assert(name.length > 0, 'the drum name is empty');

    const home = KIT[name].top;
    const top: Vector = [at(home, 0), at(home, 1), at(home, 2)];

    if (distance(find_within(cast, read_fixed(cast, name, top)), top) > APART) return Infinity;

    const stick = read_stick(side, cast);
    const spots = name === 'crash' ? SPOTS.map((share) => mix_rod(stick, share)) : [stick[1]];
    const seen = spots.map((spot) => read_drum(name, find_within(cast, spot)));
    const over = seen.filter(({ out }) => out < 1.04).map(({ high }) => Math.abs(high));

    return Math.min(Infinity, ...over);
}

function read_near(cast: Cast, name: string): number {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(name.length > 0, 'the drum name is empty');

    if (name === 'hat') {
        const high = read_board(cast, [0, 0, layout.pedal.long])[1];
        assert(high > 0, 'the height of the pedal is not positive');

        return high - BOARD_DOWN;
    }

    if (name === 'kick') return read_sole(cast, 'Right');

    return Math.min(...SIDES.map((side) => read_gap(cast, side, name as Pad)));
}

function read_pad({ name }: Heard): string {
    assert(String(name).length > 0, 'the drum name is empty');

    return name === 'flat' ? 'ride' : String(name);
}

function read_sole(cast: Cast, side: Side): number {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(side.length > 0, 'the side is empty');

    const [ankle, toes] = [`${side}Foot`, `${side}ToeBase`].map((name) => (
        find_within(cast, read_joint(cast, '', name))
    ));
    assert(ankle !== undefined, 'the position of the ankle is missing');
    assert(toes !== undefined, 'the position of the toes is missing');

    return toes[1] - ankle[1] + PEDAL_DEEP;
}

function read_stick(side: Side, cast = player.cast): Rod {
    assert(cast.layout.bones.length > 0, 'the list of bones is empty');
    assert(side.length > 0, 'the side is empty');

    const name = `stick_${side}`;

    return [read_fixed(cast, name, [0, 0, 0]), read_fixed(cast, name, [STICK, 0, 0])];
}

function read_turn(one: Rod, other: Rod): number {
    assert(distance(...one) > 0, 'the length of the first stick is not positive');
    assert(distance(...other) > 0, 'the length of the second stick is not positive');

    const [along, across] = [subtract(one[1], one[0]), subtract(other[1], other[0])];
    const gap = subtract(other[0], one[0]);
    const apart = cross(along, across);
    const wide = dot(apart, apart);
    const shares = [dot(cross(gap, across), apart) / wide, dot(cross(gap, along), apart) / wide];
    const crossed = shares.every((share) => share > 0 && share < 1);

    return crossed ? Math.sign(dot(gap, apart)) : 0;
}

describe.each(SONGS)('the drummer during the tune %s', (_, song) => {
    const tune = at(TUNES, song);

    test.each(SIDES)('the angles of the %s arm are within their limits', (side) => {
        const strains = list_beats(tune, 24).flatMap((beat) => {
            play(tune, beat);

            return list_strains(read_bends(player.cast, '', side));
        });

        expect(strains).toEqual([]);
    });

    test.each(SIDES)('the fingers of the %s hand are closed around the stick', (side) => {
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
            assert(thumb !== undefined, 'the position of the thumb is missing');
            assert(index !== undefined, 'the position of the index finger is missing');

            expect(dot(thumb, index)).toBeLessThan(0);
        }
    });

    test('no stick passes through a drum or a cymbal', () => {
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

    test('the sticks do not pass through each other', () => {
        let before = 0;

        for (const beat of list_beats(tune, 60)) {
            play(tune, beat);
            const turn = read_turn(read_stick('Left'), read_stick('Right'));
            expect([beat, before * turn < 0]).toEqual([beat, false]);
            before = turn;
        }
    }, LONG);
});

describe.each([['fetch', 1], ['play', 2]] as const)('the hits of the tune %s', (_, song) => {
    const tune = at(TUNES, song);

    test.each(SIDES)('the %s hand hits the drum from above on the beat', (side) => {
        for (const { beat, place } of read_hits(tune, side)) {
            assert(place !== 'click', 'the hit is not on a drum');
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

describe('the count-in before the song', () => {
    test('the sticks touch on each beat', () => {
        for (const { beat } of CLICKS.right) {
            play(CLICKS, beat);
            const gap = find_rod_gap(read_stick('Left'), read_stick('Right'));

            expect(Math.abs(gap - STICK_THICK)).toBeLessThan(0.02);
        }
    });

    test('the sticks are apart between two beats', () => {
        for (const { beat } of CLICKS.right.slice(1)) {
            play(CLICKS, beat - 0.5);

            expect(find_rod_gap(read_stick('Left'), read_stick('Right'))).toBeGreaterThan(0.6);
        }
    });
});

describe.each([[0, 16], [1, 14], [2, 9]])('the drummer on step %d', (step, seconds) => {
    test('the angles of both arms are within their limits', async () => {
        const scene = await load_scene('static-memory-allocation', library);
        const strains: string[] = [];

        play_run(scene, { frame: 1 / 30, seconds, started: 0, step }, ({ casts }) => {
            const cast = casts.find(({ layout: { bones } }) => bones.includes('stick_Left'));
            assert(cast !== undefined, 'the cast of the drummer is missing');

            for (const side of SIDES) strains.push(...list_strains(read_bends(cast, '', side)));
        });

        expect(strains).toEqual([]);
    }, LONG);
});

describe.each([
    ['primary-colors', 1, colors],
    ['primary-colors', 2, colors],
    ['biodigital-jazz', 0, jazz],
    ['biodigital-jazz', 1, jazz],
    ['static-memory-allocation', 1, count],
    ['static-memory-allocation', 2, count],
] as const)('the drums on %s, step %d', (page, step, notes) => {
    test('each audible hit is visible and each visible hit is audible', async () => {
        const show = { frame: FRAME, notes, page, step, voices: ['drums'] };
        const wrong: string[] = [];
        const before = new Map<string, readonly number[]>();
        const raised = new Set<string>();
        let [last, struck] = [0, 0];

        const written = await attend(library, show, (picture, heard) => {
            const cast = find_drummer(picture);
            const spent = picture.clock - last;
            const time = picture.clock.toFixed(2);
            last = picture.clock;

            for (const name of [...PADS, ...PEDALS]) {
                const hits = heard.filter((hit) => read_pad(hit) === name);
                const gap = read_near(cast, name);
                const gaps = [...(before.get(name) ?? []), gap].slice(-9);
                const falls = (gaps.at(-2) ?? gap) - gap;
                before.set(name, gaps);

                for (const { loud } of list_struck(hits)) {
                    struck += 1;

                    if (Math.min(...gaps) < LANDED) continue;

                    wrong.push(`${name} is only heard at ${time}, ${loud} loud`);
                }

                if (gap > APART) raised.add(name);

                const landed = gap < LANDED && raised.delete(name);

                if (!landed) continue;
                if (falls / spent < STROKE_PACE) continue;
                if (hits.some(({ late }) => Math.abs(late) < 0.07)) continue;

                wrong.push(`${name} is only seen at ${time}`);
            }
        });

        expect(struck).toBeGreaterThanOrEqual(written);
        expect(wrong).toEqual([]);
    }, LONG);
});

describe('the drum kit', () => {
    const parts = [
        'crash',
        'floor',
        'kick',
        'pedal_hats',
        'ride',
        'snare',
        'stem_crash',
        'stem_hats',
        'stem_ride',
        'stool',
    ] as const;

    test('the parts are more than 0.1 apart', () => {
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
                if (other === name.replace('pedal', 'stem')) continue;

                expect([name, other, find_room(one, two, 0.3) > TOUCHES]).toEqual([
                    name,
                    other,
                    true,
                ]);
            }
        }
    }, LONG);
});

describe('the pedal of the hi-hat', () => {
    const { long, wide } = layout.pedal;
    const tune = at(TUNES, 2);

    test('the sole of the shoe rests on the pedal and does not pass through it', () => {
        for (const beat of list_beats(tune, 8)) {
            play(tune, beat);

            const hinge = read_board(player.cast, VECTOR_ZERO);
            const axes = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((way) => (
                subtract(read_board(player.cast, way), hinge)
            ));
            const shoe = read_places(player.cast, skin)
                .filter((_, index) => SHOE.includes(at(skin.leads, index)))
                .map((place) => axes.map((axis) => dot(subtract(place, hinge), axis)));
            const heights = shoe.map((place) => at(place, 1));
            const touching = shoe.filter((place) => at(place, 1) < TOUCHES);

            expect(Math.min(...heights)).toBeWithin(-0.03, 0.05);
            expect(touching.every(([across]) => Math.abs(across ?? wide) < wide / 2)).toBe(true);
            expect(touching.every(([, , ahead]) => (ahead ?? 0) > 0)).toBe(true);
            expect(touching.every(([, , ahead]) => (ahead ?? long) < long)).toBe(true);
        }
    });

    test('the foot reaches the pedal from above without crossing its edge', () => {
        const lifts: number[] = [];
        let crossed = 0;

        for (let tread = 0; tread <= 1; tread += 0.02) {
            let lift = Infinity;
            play(tune, 0.5, tread);

            const hinge = read_board(player.cast, VECTOR_ZERO);
            const axes = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((way) => (
                subtract(read_board(player.cast, way), hinge)
            ));

            for (const [index, place] of read_places(player.cast, skin).entries()) {
                if (!SHOE.includes(at(skin.leads, index))) continue;

                lift = Math.min(lift, place[1]);

                const spot = axes.map((axis) => dot(subtract(place, hinge), axis));
                const [across, high, ahead] = [at(spot, 0), at(spot, 1), at(spot, 2)];

                if (Math.abs(across) > wide / 2) continue;
                if (Math.abs(ahead - long / 2) > long / 2) continue;

                crossed += 1;
                lift = Math.min(lift, high);

                expect(high).toBeGreaterThan(-0.05);
            }

            lifts.push(lift);
        }

        expect(crossed).toBeGreaterThan(1000);
        expect(Math.max(...lifts)).toBeWithin(0.3, 0.9);
    });

    test('the leg does not touch the snare while the foot moves to the pedal', () => {
        for (let tread = 0; tread <= 1; tread += 0.025) {
            play(tune, 0.5, tread);
            const places = read_places(player.cast, skin);
            const leg = pick_solid(skin, places, (lead) => SHOE_LEG.includes(lead));
            const snare = pick_solid(skin, places, (lead) => lead === 'snare');

            expect([tread, find_room(leg, snare, 0.5) > TOUCHES]).toEqual([tread, true]);
        }
    });

    test('is up and the cymbals are open while the foot is on the floor', () => {
        const [x, y, z] = [0, 1, 2].map((axis) => at(KIT.hats.top, axis));

        for (const beat of list_beats(tune, 4)) {
            play(tune, beat, 0);

            const [upper, lower] = ['hats', 'hats_low'].map((name) => (
                read_fixed(player.cast, name, [x ?? 0, y ?? 0, z ?? 0])[1]
            ));

            expect((upper ?? 0) - (lower ?? 0)).toBeCloseTo(0.3, 6);
            expect(read_board(player.cast, [0, 0, long])[1]).toBeCloseTo(BOARD_UP, 1);
        }
    });

    test('the rise of the pedal is proportional to the gap between the cymbals', () => {
        const [x, y, z] = [0, 1, 2].map((axis) => at(KIT.hats.top, axis));
        const seen = list_beats(tune, 16).map((beat) => {
            play(tune, beat);
            const [upper, lower] = ['hats', 'hats_low'].map((name) => (
                read_fixed(player.cast, name, [x ?? 0, y ?? 0, z ?? 0])[1]
            ));

            return {
                board: read_board(player.cast, [0, 0, long])[1],
                parted: (upper ?? 0) - (lower ?? 0),
            };
        });
        const boards = seen.map(({ board }) => board);

        expect(Math.min(...boards)).toBeCloseTo(BOARD_DOWN, 1);
        expect(Math.max(...boards)).toBeCloseTo(BOARD_UP, 1);

        for (const { board, parted } of seen) {
            const risen = (board - BOARD_DOWN) / (BOARD_UP - BOARD_DOWN);
            expect(parted / 0.3).toBeWithin(risen - 0.05, risen + 0.05);
        }
    });

    test('the leg does not touch the stand or the snare', () => {
        for (const beat of [0.5, 1]) {
            play(tune, beat);
            const places = read_places(player.cast, skin);
            const leg = pick_solid(skin, places, (lead) => [...SHOE, 'LeftLeg'].includes(lead));

            const stand = pick_solid(skin, places, (lead, place) => (
                lead === 'stem_hats' && place[1] > APART
            ));
            const snare = pick_solid(skin, places, (lead) => lead === 'snare');

            expect(find_room(leg, stand, 0.5)).toBeGreaterThan(TOUCHES);
            expect(find_room(leg, snare, 0.5)).toBeGreaterThan(TOUCHES);
        }
    });

    test('the foot is on the floor until the stand has arrived', async () => {
        const scene = await load_scene('static-memory-allocation', library);
        const soles: number[] = [];
        const steps: number[] = [];
        let last: Vector | null = null;

        play_run(scene, { frame: FRAME, seconds: 6.8, started: 0, step: 0 }, (picture) => {
            const cast = find_drummer(picture);
            const ankle = read_joint(cast, '', 'LeftFoot');
            const arrived = distance(read_board(cast, VECTOR_ZERO), HINGE) < APART;

            if (last !== null) steps.push(distance(ankle, last));
            if (!arrived) soles.push(ankle[1]);

            last = ankle;
        });

        expect(Math.max(...soles)).toBeWithin(0.92, 0.94);
        expect(Math.max(...steps) / FRAME).toBeWithin(4, 12);
    }, LONG);
});

test('the stand of the hi-hat moves in and out without touching the leg', async () => {
    const scene = await load_scene('static-memory-allocation', library);
    const rooms: number[] = [];
    let started = 0;

    for (const { frame, seconds, step } of [
        { frame: FRAME, seconds: 4.5, step: 0 },
        { frame: 4 * FRAME, seconds: 2, step: 0 },
        { frame: FRAME, seconds: 3, step: 1 },
        { frame: 4 * FRAME, seconds: 1, step: 0 },
    ]) {
        started = play_run(scene, { frame, seconds, started, step }, (picture) => {
            if (frame > FRAME) rooms.push(find_stand_room(picture));
        });
    }

    expect(rooms.length).toBeGreaterThan(80);
    expect(Math.max(...rooms)).toBe(0.5);
    expect(Math.min(...rooms)).toBeWithin(TOUCHES, 0.3);
}, LONG);

test('the foot is on the floor when the stand of the hi-hat has moved away', async () => {
    const scene = await load_scene('static-memory-allocation', library);
    const soles: number[] = [];
    let started = 0;

    for (const { seconds, step } of [{ seconds: 9, step: 0 }, { seconds: 3, step: 1 }]) {
        started = play_run(scene, { frame: FRAME, seconds, started, step }, skip);
    }

    play_run(scene, { frame: FRAME, seconds: 2, started, step: 0 }, (picture) => {
        const cast = find_drummer(picture);
        const gone = distance(read_board(cast, VECTOR_ZERO), HINGE);
        if (gone > layout.pedal.long) soles.push(read_joint(cast, '', 'LeftFoot')[1]);
    });

    expect(soles.length).toBeGreaterThan(100);
    expect(Math.min(...soles)).toBeWithin(0.92, 0.94);
    expect(Math.max(...soles)).toBeWithin(0.92, 0.94);
}, LONG);

test('the kick drum with the title does not move when the page returns to step 0', async () => {
    const scene = await load_scene('static-memory-allocation', library);
    const home: Vector = [0, 3, 3];
    const moved: number[] = [];
    let started = 0;

    for (const { seconds, step } of [{ seconds: 9, step: 0 }, { seconds: 5, step: 1 }]) {
        started = play_run(scene, { frame: FRAME, seconds, started, step }, skip);
    }

    play_run(scene, { frame: FRAME, seconds: 4, started, step: 0 }, (picture) => {
        const cast = find_drummer(picture);
        moved.push(distance(find_within(cast, read_fixed(cast, 'kick', home)), home));
    });

    expect(moved.length).toBeGreaterThan(100);
    expect(Math.max(...moved)).toBeLessThan(APART);
}, LONG);

describe('read_stroke', () => {
    const hit = { beat: 0, hard: 1, place: 'snare' } as const;

    test('lift, bend and tilt are 0 at the start and at the end', () => {
        for (const share of [0, 1]) {
            const { bent, lift, tipped } = read_stroke({ from: hit, gap: 1, share, to: hit }, 2);

            expect(bent).toBeCloseTo(0, 6);
            expect(lift).toBeCloseTo(0, 6);
            expect(tipped).toBeCloseTo(0, 6);
        }
    });

    test('throws for a share outside 0 to 1, a gap of 0 or a negative distance', () => {
        for (const share of [-0.1, 1.1, Number.NaN]) {
            expect(() => read_stroke({ from: hit, gap: 1, share, to: hit }, 2)).toThrow();
        }

        expect(() => read_stroke({ from: hit, gap: 0, share: 0.5, to: hit }, 2)).toThrow();
        expect(() => read_stroke({ from: hit, gap: 1, share: 0.5, to: hit }, -1)).toThrow();
    });
});
