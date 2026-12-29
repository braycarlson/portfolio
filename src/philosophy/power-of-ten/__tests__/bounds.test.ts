import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { is_within } from '@/philosophy/engine/__tests__/within';
import { BOUND_TOTAL, describe_bounds } from '@/philosophy/engine/bounds';
import { CUBE_SIZE } from '@/philosophy/engine/measures';
import { Pond } from '@/philosophy/engine/pond';
import { create_random } from '@/philosophy/engine/random';
import { add, at, subtract, turn_vector } from '@/philosophy/engine/vector';
import { World } from '@/philosophy/engine/world';
import { PAGES } from '../content';
import { find_source } from '../scenes';
import { BrokenCube, PIECE_LISTS } from '../scenes/assertions/pieces';
import { find_props } from './solids';
import type { Scene } from '@/philosophy/engine/scene';

const FRAME = 1 / 60;
const FRAMES_BETWEEN = 12;
const NAMED = Object.freeze(PAGES.map(({ name }, index) => [name, index] as const));
const ROUGH_MOST = 0.1095;
const SPOTS = 4000;
const TIMEOUT_MS = 60_000;

interface Seen {
    readonly drawn: number;
    readonly missed: readonly string[];
}

function numbers_of(name: string, kind: string): readonly number[] {
    assert(name.length > 0, 'the list name is empty');
    assert(kind.length > 0, 'the list type is empty');

    const line = PIECE_LISTS.split('\n').find((text) => text.includes(` ${name}[`));
    assert(line !== undefined, 'the shader source does not contain the list');

    const items = line.slice(line.indexOf('](') + 2, line.lastIndexOf(')'));

    return items.replaceAll(`${kind}(`, '').replaceAll(')', '').split(',').map(Number);
}

function look(scene: Scene): Seen {
    assert(scene.steps.length > 0, 'the scene has no steps');

    const { bounds } = scene;
    const solid = bounds.filter(({ airy }) => !airy);
    const props = find_props(scene.uniforms);
    describe_bounds(bounds);

    const doubled = new Set(solid.map(({ index }) => index)).size === solid.length
        ? []
        : ['two solid bounding boxes have the same index'];

    const missed = props
        .filter(({ edges }) => edges.some((edge) => edge[1] > 0))
        .filter(({ edges }) => (
            !solid.some((bound) => edges.every((edge) => is_within(bound, edge)))
        ))
        .map(({ name }) => name);

    return { drawn: props.length, missed: [...doubled, ...missed] };
}

describe('the bounds of the props', () => {
    test.each(NAMED)('contain all props above the water in %s', (_, index) => {
        const { kit, scene: SceneFor } = find_source(index);
        const world = new World();
        const scene = new SceneFor(world);
        const missed = new Set<string>();
        let drawn = 0;
        scene.prepare();

        for (const [step, seconds] of SceneFor.seconds.entries()) {
            scene.play(step);

            for (let frame = 0; frame < seconds / FRAME; frame += 1) {
                scene.advance(world.advance(FRAME), FRAME);

                if (frame % FRAMES_BETWEEN > 0) continue;

                const seen = look(scene);
                drawn += seen.drawn;

                for (const name of seen.missed) missed.add(`${name} in step ${step + 1}`);
            }
        }

        expect([...missed]).toEqual([]);
        expect(drawn > 0).toBe(kit.props !== undefined);
    }, TIMEOUT_MS);
});

describe('the pieces of the broken cube', () => {
    test('are inside their bounds with the maximum roughness of the cuts', () => {
        const above = numbers_of('piece_above', 'int');
        const below = numbers_of('piece_below', 'int');
        const homes = numbers_of('piece_homes', 'vec4');
        const looks = numbers_of('cut_looks', 'vec2');
        const planes = numbers_of('cut_planes', 'vec4');
        const cuts = Array.from({ length: planes.length / 4 }, (_, cut) => cut);
        const cube = new BrokenCube([3, 1, -2]);
        const random = create_random(77);
        const pond = new Pond();
        let checked = 0;
        const missed = new Set<number>();

        for (let frame = 0; frame < 40; frame += 1) cube.advance(FRAME, pond);

        const bounds = cube.bound(2);
        const spots = cube.uniforms['u_piece_spot'] as readonly number[];
        const turns = cube.uniforms['u_piece_turn'] as readonly number[];

        for (let index = 0; index < SPOTS; index += 1) {
            const place = [0, 1, 2].map(() => CUBE_SIZE * (2 * random() - 1));
            const own = [at(place, 0), at(place, 1), at(place, 2)] as const;

            for (const [piece, bound] of bounds.entries()) {
                const held = cuts.every((cut) => {
                    const away = own[0] * at(planes, 4 * cut)
                        + own[1] * at(planes, 4 * cut + 1)
                        + own[2] * at(planes, 4 * cut + 2)
                        - at(planes, 4 * cut + 3);

                    const rough = ROUGH_MOST * Math.abs(at(looks, 2 * cut));
                    const over = Math.floor(at(above, piece) / 2 ** cut) % 2 === 1;
                    const under = Math.floor(at(below, piece) / 2 ** cut) % 2 === 1;

                    if (over) return away > -rough;

                    return under ? away < rough : true;
                });

                if (!held) continue;

                const home = [0, 1, 2].map((axis) => at(homes, 4 * piece + axis));
                const from = subtract(own, [at(home, 0), at(home, 1), at(home, 2)]);
                const turn = [0, 1, 2, 3].map((part) => at(turns, 4 * piece + part));

                const moved = turn_vector(from, [
                    at(turn, 0),
                    at(turn, 1),
                    at(turn, 2),
                    at(turn, 3),
                ]);

                const spot = [0, 1, 2].map((axis) => at(spots, 4 * piece + axis));
                checked += 1;

                if (!is_within(bound, add(moved, [at(spot, 0), at(spot, 1), at(spot, 2)]))) {
                    missed.add(piece);
                }
            }
        }

        expect(bounds.length).toBe(above.length);
        expect(bounds.length + 3).toBeLessThanOrEqual(BOUND_TOTAL);
        expect(checked).toBeGreaterThan(SPOTS);
        expect([...missed]).toEqual([]);
    });
});
