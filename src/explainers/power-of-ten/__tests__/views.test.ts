import { describe, expect, test } from 'bun:test';
import { Camera, look_through, project, type Look } from '@/explainers/engine/camera';
import { MEASURES } from '@/explainers/engine/measures';
import { Playback } from '@/explainers/engine/playback';
import { add, is_vector, type Pair, type Vector } from '@/explainers/engine/vector';
import { World } from '@/explainers/engine/world';
import { assert } from '@/utils/assert';
import { PAGES } from '../content';
import { find_source } from '../scenes';
import { LAPTOP, layout_of, PAGE_SIZES, type PageBoxes } from './layouts';
import {
    find_view,
    move_closer,
    type Box,
    type CloseUp,
    type Framing,
    type Layout,
} from '@/explainers/engine/framing';
import type { StonePlace } from '@/explainers/engine/stones';

const FRAME = 1 / 60;
const LAYOUT = layout_of(LAPTOP);
const PARTS = Object.freeze([-1, -0.5, 0, 0.5, 1]);
const RIM_SPOTS = 24;
const TIMEOUT_MS = 60_000;

const RULES = Object.freeze(PAGES.flatMap(({ kind, name }, index) => {
    return kind === 'rule' ? [[name, index] as const] : [];
}));

interface Goal {
    readonly close_up: CloseUp | null;
    readonly framing: Framing;
    readonly step: number;
}

interface Shot {
    readonly boxes: PageBoxes;
    readonly look: Look;
}

function find_covered(goal: Goal, boxes: PageBoxes): readonly string[] {
    assert(goal.framing.path.length > 0, 'the picture has nothing in it');
    assert(boxes.width > 0, 'the page has no width');

    const { close_up, framing } = goal;
    const shot = shoot(goal, boxes);
    const { header, name, script, sound } = boxes;
    const corners = [header, name, sound];
    const flies = close_up ? close_up.flights === true : true;
    const shown = close_up ?? framing;
    const [x, , z] = MEASURES.glass_center;
    const flight = [[x, MEASURES.flight_top, z], [x - 2.7, 3, z]] as const;

    const things = [
        ...shown.path.map((spot) => ({ boxes: [...corners, script], name: 'path', spot })),
        ...shown.wall.map((spot) => ({ boxes: [...corners, script], name: 'wall', spot })),
        ...rim_spots().map((spot) => ({ boxes: corners, name: 'bowl', spot })),
        ...(flies ? flight : []).map((spot) => ({ boxes: corners, name: 'ball', spot })),
    ];

    const covered = things
        .filter(({ boxes: words, spot }) => words.some((box) => is_in(place_in(shot, spot), box)))
        .map(({ name: thing }) => thing);

    const halved = (framing.approach ?? []).some((stone) => is_halved(stone, shot));

    return [...new Set(covered), ...(halved ? ['a stone at the player'] : [])];
}

function find_goals(index: number): readonly Goal[] {
    assert(index < PAGES.length, 'there is no such page');

    const { scene } = find_source(index);
    const playback = new Playback({ camera: new Camera(), measure, scene, world: new World() });
    const goals: Goal[] = [];

    for (const [step, seconds] of scene.seconds.entries()) {
        playback.begin(step);

        for (let clock = 0; clock < seconds; clock += FRAME) {
            playback.advance(FRAME);
            const { close_up, framing } = playback.scene;

            const known = goals.some((goal) => {
                return goal.close_up === close_up && goal.framing === framing;
            });

            if (!known) goals.push({ close_up, framing, step: step + 1 });
        }
    }

    return goals;
}

function is_halved({ x, z }: StonePlace, shot: Shot): boolean {
    assert(Number.isFinite(x + z), 'a stone lies at a spot');
    assert(shot.boxes.controls.top > 0, 'the player is not on the page');

    const { controls, header, script } = shot.boxes;
    const beside = script.left > controls.right;
    const floor = beside ? controls.top : script.top;

    const spots = PARTS.flatMap((far) => PARTS.flatMap((near) => {
        const { stone_half, stone_top } = MEASURES;

        return [0, stone_top].map((high) => {
            return place_in(shot, [x + far * stone_half, high, z + near * stone_half]);
        });
    }));

    const gone = spots.every(([across]) => across <= header.left);
    const above = spots.every(([, down]) => down <= floor);

    return gone ? false : !above;
}

function is_in([across, down]: Pair, { bottom, left, right, top }: Box): boolean {
    assert(Number.isFinite(across + down), 'a spot is somewhere on the page');
    assert(left < right, 'the box has no width');
    assert(top < bottom, 'the box has no height');

    return [across > left, across < right, down > top, down < bottom].every(Boolean);
}

function measure(): Layout {
    return LAYOUT;
}

function place_in({ boxes: { height, width }, look }: Shot, spot: Vector): Pair {
    assert(Math.min(height, width) > 0, 'the page has no size');
    assert(look.basis.length === 9, 'a basis has three axes');
    assert(is_vector(spot), 'only a spot can be placed');

    const [x, y] = project(look, spot);

    return [(x + 1) * width / 2, (1 - y) * height / 2];
}

function rim_spots(): readonly Vector[] {
    const { glass_center, glass_radius } = MEASURES;

    const spots = Array.from({ length: RIM_SPOTS }, (_, index) => {
        const turn = 2 * Math.PI * index / RIM_SPOTS;

        return add(glass_center, [glass_radius * Math.cos(turn), 0, glass_radius * Math.sin(turn)]);
    });

    assert(spots.length === RIM_SPOTS, 'the rim is not all there');

    return spots;
}

function shoot({ close_up, framing }: Goal, boxes: PageBoxes): Shot {
    assert((close_up?.zoom_max ?? 1) >= 1, 'a close up is never further away');
    assert(framing.path.length > 0, 'the picture has nothing in it');
    assert(boxes.width > 0, 'the page has no width');

    const aspect = boxes.width / boxes.height;
    const view = find_view(framing, layout_of(boxes));
    const lens = close_up ? move_closer(view, close_up, aspect) : view.lens;

    return { boxes, look: look_through(lens, aspect) };
}

describe.each(RULES)('the picture of %s', (_, index) => {
    const goals = find_goals(index);

    test.each([...PAGE_SIZES])('stays clear of the words and the player on %s', (_, boxes) => {
        const covered = goals.flatMap((goal) => {
            const near = goal.close_up ? 'close' : 'wide';

            return find_covered(goal, boxes).map((thing) => `${thing}, step ${goal.step}, ${near}`);
        });

        expect(covered).toEqual([]);
    }, TIMEOUT_MS);

    test.each([...PAGE_SIZES])('stands inside the page on %s', (_, boxes) => {
        for (const goal of goals) {
            const shot = shoot(goal, boxes);
            const { path, wall } = goal.close_up ?? goal.framing;

            for (const spot of [...path, ...wall]) {
                const [across, down] = place_in(shot, spot);

                expect(across).toBeGreaterThan(0);
                expect(across).toBeLessThan(boxes.width);
                expect(down).toBeGreaterThan(0);
                expect(down).toBeLessThan(boxes.controls.top);
            }
        }
    }, TIMEOUT_MS);
});
