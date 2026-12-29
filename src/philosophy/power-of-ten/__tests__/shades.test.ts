import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { clamp, mix_vector } from '@/philosophy/engine/easing';
import { MEASURES } from '@/philosophy/engine/measures';
import { Pond } from '@/philosophy/engine/pond';
import { create_random, type Random } from '@/philosophy/engine/random';
import {
    add,
    at,
    cross,
    distance,
    dot,
    is_vector,
    length,
    normalize,
    scale,
    subtract,
    VECTOR_UP,
    type Vector,
} from '@/philosophy/engine/vector';
import { describe_walls, Wall } from '@/philosophy/engine/walls';
import { World } from '@/philosophy/engine/world';
import {
    aim_between,
    BEAM_LONG,
    BEAM_SOFT,
    BEAM_SOFTENS,
    describe_light,
    HOLE_NEAR,
    HOLE_SOFTENS,
    LIGHT_HEIGHT,
    Mirror,
    MIRROR_RIM,
    MIRROR_SIZE,
    MIRROR_TOTAL,
    SHADE_SOFT,
    turn_aside,
} from '../scenes/pointers/mirrors';
import { OPENING, POINTERS } from '../scenes/pointers/scene';
import { describe_shades, type Shade, type Surroundings } from '../scenes/pointers/shades';
import type { Uniforms } from '@/philosophy/engine/gpu';

const FRAME = 1 / 60;
const FRAMES_BETWEEN = 15;
const NOTHING: Row = Object.freeze([0, 0, 0, 0] as const);
const OPEN_LEAST = 0.002;
const PLACES = 600;
const SPOTS_EACH = 40;
const TIMEOUT_MS = 60_000;

type Row = readonly [number, number, number, number];
type RowPair = readonly [Row, Row];
type VectorPair = readonly [Vector, Vector];

interface Light {
    readonly balls: readonly Shade[];
    readonly beams: number;
    readonly faces: readonly Row[];
    readonly mirrors: readonly Row[];
    readonly shades: readonly Row[];
    readonly turns: number;
    readonly walls: RowPair;
    readonly ways: readonly Row[];
}

interface Meeting {
    readonly met: Vector;
    readonly open: number;
}

interface Past {
    readonly inner: boolean;
    readonly name: string;
    readonly named: boolean;
    readonly open: number;
}

function create_mirrors(spots: readonly Vector[], random: Random): readonly Mirror[] {
    assert(spots.length > 2, 'there are fewer than 3 positions');
    assert(typeof random === 'function', 'the random source is not a function');

    return spots.slice(1, -1).map((spot, index) => {
        const aim = aim_between(at(spots, index), spot, at(spots, index + 2));
        const facing = turn_aside(aim, 5 * random() - 2.5);
        const mirror = new Mirror(spot, facing);
        mirror.set(random() < 0.95, facing);

        return mirror;
    });
}

function create_surroundings(pond: Pond, random: Random): Surroundings {
    assert(pond !== null, 'the pond is null');
    assert(typeof random === 'function', 'the random source is not a function');

    const total = 2 + Math.floor(MIRROR_TOTAL * random());
    const spots: Vector[] = [OPENING.spot, [10 - 8 * random(), LIGHT_HEIGHT, 0]];

    for (let index = 1; index < total; index += 1) {
        const [x, y, z] = at(spots, index);
        const angle = 2 * Math.PI * random();
        const far = 3 + 11 * random();
        spots.push([x + far * Math.cos(angle), y, z + far * Math.sin(angle)]);
    }

    const legs = spots.slice(1).map((spot, index): VectorPair => [at(spots, index), spot]);

    const balls = Array.from({ length: 4 }, () => ({
        size: 0.15 + 0.45 * random(),
        spot: pick_beside(at(legs, Math.floor(legs.length * random())), random),
    }));

    const beside = pick_beside(at(legs, Math.floor(legs.length * random())), random);
    const mirrors = create_mirrors(spots, random);

    return { balls, mirrors, opening: OPENING, wall: create_wall(beside, pond, random) };
}

function create_wall([x, , z]: Vector, pond: Pond, random: Random): Wall {
    assert(Number.isFinite(x + z), 'the position of the wall is not finite');
    assert(pond !== null, 'the pond is null');
    assert(typeof random === 'function', 'the random source is not a function');

    const wall = new Wall({
        height: 0.4 + 1.8 * random(),
        hole: random() < 0.5 ? 0 : 0.1 + 0.3 * random(),
        length: 0.5 + 3 * random(),
        thick: 0.1 + 0.3 * random(),
        turned: random() < 0.5,
        x,
        z,
    });

    wall.set(true);
    wall.move(false);
    wall.advance(random() < 0.6 ? 0 : 1.5 * random(), pond, random);

    return wall;
}

function flat({ 0: x, 1: y, 2: z }: Row): Vector {
    assert(Number.isFinite(x + y + z), 'a value of the row is not finite');

    return [x, y, z];
}

function follow(light: Light, beam: number, spot: Vector): readonly Past[] {
    assert(beam < light.beams, 'the beam index is out of range');
    assert(is_vector(spot), 'the position is not a valid vector');

    const found: Past[] = [];
    let from = spot;
    let open = 1;

    for (let leg = beam; leg >= 0; leg -= 1) {
        const meeting = leg > 0 ? meet_mirror(light, leg, from) : meet_hole(from);
        open *= meeting.open;

        if (open < OPEN_LEAST) return found;

        const turn = beam - leg;
        const row = turn < light.turns ? at(light.shades, 2 * leg + Math.min(turn, 1)) : NOTHING;
        const passed = list_past(light, from, meeting.met, leg - 1, row);
        const inner = turn > 0;

        found.push(...passed.map((past) => (
            { ...past, inner, name: `${past.name}, ${beam} on ${leg}` }
        )));

        open *= passed.reduce((product, past) => product * past.open, 1);
        from = meeting.met;
    }

    assert(found.length > 0, 'the list of objects on the light path is empty');

    return found;
}

function list_past(
    light: Light,
    from: Vector,
    to: Vector,
    spared: number,
    row: Row,
): readonly Omit<Past, 'inner'>[] {
    assert(is_vector(from, to), 'an end point of the light path is not a valid vector');
    assert(row.every((value) => value >= 0), 'the row contains a negative value');
    assert(spared < light.mirrors.length, 'the index of the spared mirror is out of range');

    const [balls_end, mirrors_first, mirrors_end, walls] = row;

    const round = light.balls.map((ball, index) => ({
        name: `ball ${index}`,
        named: index < balls_end,
        open: past_ball(from, to, ball),
    }));

    const flats = light.mirrors.map((mirror, index) => ({
        name: `mirror ${index}`,
        named: index >= mirrors_first ? index < mirrors_end : false,
        open: index === spared ? 1 : past_mirror(from, to, mirror, at(light.faces, index)),
    }));

    const wall = { name: 'wall', named: walls > 0, open: past_wall(from, to, light.walls) };

    return [...round, ...flats, wall];
}

function meet_hole(spot: Vector): Meeting {
    assert(is_vector(spot), 'the position is not a valid vector');

    const { glass_center } = MEASURES;
    const share = (OPENING.spot[0] - spot[0]) / (glass_center[0] - spot[0]);

    if (!(share > 0)) return { met: spot, open: 0 };
    if (share >= 1) return { met: spot, open: 0 };

    const soft = BEAM_SOFT + HOLE_SOFTENS * share;
    const through = add(spot, scale(subtract(glass_center, spot), share));
    const off = distance(through, OPENING.spot);
    const met = add(spot, scale(subtract(through, spot), HOLE_NEAR));

    return { met, open: 1 - smoothstep(OPENING.size - soft, OPENING.size + soft, off) };
}

function meet_mirror(light: Light, beam: number, spot: Vector): Meeting {
    assert(beam > 0, 'the beam index is not positive');
    assert(beam < light.beams, 'the beam index is out of range');
    assert(is_vector(spot), 'the position is not a valid vector');

    const { faces, mirrors, ways } = light;
    const center = flat(at(mirrors, beam - 1));
    const facing = flat(at(faces, beam - 1));
    const way = flat(at(ways, beam));
    const far = dot(subtract(spot, center), facing) / dot(way, facing);

    if (!(far > 0)) return { met: spot, open: 0 };

    const met = subtract(spot, scale(way, far));
    const soft = BEAM_SOFT + BEAM_SOFTENS * far;
    const round = 1 - smoothstep(MIRROR_SIZE - soft, MIRROR_SIZE + soft, distance(met, center));

    return { met, open: round * smoothstep(-0.02, 0.04, met[1]) };
}

function past_ball(from: Vector, to: Vector, { size, spot }: Shade): number {
    assert(is_vector(from, to, spot), 'a position is not a valid vector');
    assert(size > 0, 'the size of the ball is not positive');

    const way = subtract(to, from);
    const share = dot(subtract(spot, from), way) / dot(way, way);

    if (share <= 0) return 1;
    if (share >= 1) return 1;

    const soft = Math.max(SHADE_SOFT * share, 0.006);

    return smoothstep(-soft, soft, distance(add(from, scale(way, share)), spot) - size);
}

function past_mirror(from: Vector, to: Vector, mirror: Row, face: Row): number {
    assert(is_vector(from, to), 'an end point of the light path is not a valid vector');
    assert(face.length === mirror.length, 'the lengths of the mirror and face rows differ');

    if (mirror[3] < 0.5) return 1;

    const center = flat(mirror);
    const facing = flat(face);
    const way = subtract(to, from);
    const share = dot(subtract(center, from), facing) / dot(way, facing);

    if (!(share > 0.0005)) return 1;
    if (share >= 0.9995) return 1;

    const soft = Math.max(SHADE_SOFT * share, 0.012);
    const off = distance(add(from, scale(way, share)), center);

    return smoothstep(-soft, soft, off - MIRROR_SIZE - MIRROR_RIM);
}

function past_wall(from: Vector, to: Vector, [place, size]: RowPair): number {
    assert(is_vector(from, to), 'an end point of the light path is not a valid vector');
    assert(place.length === size.length, 'the lengths of the place and size rows differ');

    if (place[2] >= 2 * size[1]) return 1;

    const middle: Vector = [place[0], size[1] - place[2], place[1]];
    const start = to_wall(subtract(from, middle), place[3] > 0.5);
    const end = to_wall(subtract(to, middle), place[3] > 0.5);

    const faces = [-size[2], size[2]].map((face) => {
        const share = (face - start[0]) / (end[0] - start[0]);

        if (!(share > 0)) return 1;
        if (share >= 1) return 1;

        const [, y, z] = add(start, scale(subtract(end, start), share));
        const soft = Math.max(SHADE_SOFT * share, 0.006);
        const beyond = Math.max(Math.abs(y) - size[1], Math.abs(z) - size[0]);
        const round = smoothstep(-soft, soft, beyond);

        if (size[3] === 0) return round;

        return Math.max(round, 1 - smoothstep(size[3] - soft, size[3] + soft, Math.hypot(y, z)));
    });

    return Math.min(...faces);
}

function pick_beside([from, to]: VectorPair, random: Random): Vector {
    assert(is_vector(from, to), 'an end point of the light path is not a valid vector');
    assert(typeof random === 'function', 'the random source is not a function');

    const along = mix_vector(from, to, 1.3 * random());
    const off = 2.4 * random();
    const beside = normalize([random() - 0.5, random() - 0.5, random() - 0.5]);

    return add(along, scale(beside, off));
}

function pick_spot(light: Light, beam: number, random: Random): Vector {
    assert(beam >= 0, 'the beam index is negative');
    assert(beam < light.beams, 'the beam index is out of range');
    assert(typeof random === 'function', 'the random source is not a function');

    const { faces, mirrors, ways } = light;
    const far = 2 * BEAM_LONG * random() ** 2;
    const facing = beam === 0 ? ([1, 0, 0] as const) : flat(at(faces, beam - 1));
    const center = beam === 0 ? OPENING.spot : flat(at(mirrors, beam - 1));
    const side = normalize(cross(VECTOR_UP, facing));
    const rise = cross(facing, side);
    const angle = 2 * Math.PI * random();
    const widest = beam === 0 ? OPENING.size + 0.09 : MIRROR_SIZE + BEAM_SOFT + BEAM_SOFTENS * far;
    const off = widest * Math.sqrt(random());
    const beside = add(scale(side, off * Math.cos(angle)), scale(rise, off * Math.sin(angle)));
    const start = add(center, beside);
    const way = beam === 0 ? subtract(start, MEASURES.glass_center) : flat(at(ways, beam));

    return add(start, scale(way, far / length(way)));
}

function read_light(values: Uniforms, balls: readonly Shade[]): Light {
    assert(balls.every(({ size }) => size > 0), 'the size of a ball is not positive');
    assert(values !== null, 'the list of values is null');
    assert(typeof values['u_beam_count'] === 'number', 'u_beam_count is not a number');
    assert(typeof values['u_beam_turns'] === 'number', 'u_beam_turns is not a number');

    const [place] = read_rows(values, 'u_wall_places');
    const [size] = read_rows(values, 'u_wall_sizes');
    assert(place !== undefined, 'the position of the wall is missing');
    assert(size !== undefined, 'the size of the wall is missing');

    return {
        balls,
        beams: values['u_beam_count'],
        faces: read_rows(values, 'u_mirror_faces'),
        mirrors: read_rows(values, 'u_mirrors'),
        shades: read_rows(values, 'u_beam_shades'),
        turns: values['u_beam_turns'],
        walls: [place, size],
        ways: read_rows(values, 'u_beam_ways'),
    };
}

function read_rows(values: Uniforms, name: string): readonly Row[] {
    assert(name.startsWith('u_'), 'the uniform name does not start with u_');
    assert(values !== null, 'the list of values is null');

    const value = values[name];
    assert(typeof value === 'object', 'the value of the uniform is not a list');

    const numbers = Array.from(value as ArrayLike<number>);
    assert(numbers.length % 4 === 0, 'the number of values is not a multiple of 4');

    return Array.from({ length: numbers.length / 4 }, (_, row) => (
        numbers.slice(4 * row, 4 * row + 4) as unknown as Row
    ));
}

function sample(light: Light, random: Random): readonly Past[] {
    assert(light.beams > 0, 'the number of beams is not positive');
    assert(typeof random === 'function', 'the random source is not a function');

    const turns = Array.from({ length: SPOTS_EACH * light.beams }, (_, turn) => turn);

    return turns
        .map((turn) => turn % light.beams)
        .flatMap((beam) => follow(light, beam, pick_spot(light, beam, random)));
}

function smoothstep(low: number, high: number, value: number): number {
    assert(low < high, 'the lower edge is not less than the upper edge');
    assert(Number.isFinite(value), 'the value is not finite');

    const share = clamp((value - low) / (high - low), 0, 1);
    const step = share * share * (3 - 2 * share);
    assert(step <= 1, 'the result is greater than 1');

    return step;
}

function to_wall(spot: Vector, turned: boolean): Vector {
    assert(is_vector(spot), 'the position is not a valid vector');
    assert(typeof turned === 'boolean', 'the turned flag is not a boolean');

    const [x, y, z] = spot;

    return turned ? [z, y, x] : spot;
}

describe('describe_shades', () => {
    test('omits only objects that do not block the light in the scene', () => {
        const world = new World();
        const scene = new POINTERS.scene(world);
        const random = create_random(11);
        const wrong = new Set<string>();
        let blocked = 0;
        let left = 0;
        let named = 0;
        scene.prepare();

        for (const [step, seconds] of POINTERS.scene.seconds.entries()) {
            scene.play(step);

            for (let frame = 0; frame < seconds / FRAME; frame += 1) {
                scene.advance(world.advance(FRAME), FRAME);

                if (frame % FRAMES_BETWEEN > 0) continue;

                const passed = sample(read_light(scene.uniforms, world.balls_seen), random);
                const unnamed = passed.filter((past) => !past.named);
                blocked += passed.filter(({ open }) => open < 1).length;
                left += unnamed.length;
                named += passed.length - unnamed.length;

                for (const { name } of unnamed.filter(({ open }) => open < 1)) {
                    wrong.add(`${name} in step ${step + 1}`);
                }
            }
        }

        expect([...wrong]).toEqual([]);
        expect(blocked).toBeGreaterThan(5000);
        expect(left).toBeGreaterThan(4 * named);
    }, TIMEOUT_MS);

    test('omits only objects that do not block the light in random layouts', () => {
        const pond = new Pond();
        const random = create_random(23);

        const passed = Array.from({ length: PLACES }, (_, place) => {
            const around = create_surroundings(pond, random);
            const { balls, mirrors, wall } = around;

            const light = read_light({
                ...describe_light(mirrors),
                ...describe_shades(around),
                ...describe_walls([wall]),
            }, balls);

            return sample(light, random).map((past) => ({ ...past, place }));
        }).flat();

        const blocked = passed.filter(({ open }) => open < 1);
        const wrong = blocked.filter((past) => !past.named);

        expect(wrong.map(({ name, place }) => `${name} in place ${place}`)).toEqual([]);
        expect(blocked.filter(({ inner }) => inner).length).toBeGreaterThan(2000);
        expect(blocked.filter(({ inner }) => !inner).length).toBeGreaterThan(2000);
        expect(passed.filter((past) => !past.named).length).toBeGreaterThan(passed.length / 2);
    }, TIMEOUT_MS);
});
