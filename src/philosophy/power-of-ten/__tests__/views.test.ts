import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { Camera, look_through, project, type Look } from '@/philosophy/engine/camera';
import {
    find_view,
    move_closer,
    type Box,
    type CloseUp,
    type Framing,
    type Layout,
} from '@/philosophy/engine/framing';
import { MEASURES } from '@/philosophy/engine/measures';
import { Playback } from '@/philosophy/engine/playback';
import { add, distance, is_vector, type Pair, type Vector } from '@/philosophy/engine/vector';
import { World } from '@/philosophy/engine/world';
import { PAGES } from '../content';
import { find_source } from '../scenes';
import { LAPTOP, layout_of, PAGE_SIZES, type PageBoxes } from './layouts';
import type { StonePlace } from '@/philosophy/engine/stones';

const FRAME = 1 / 60;
const LAYOUT = layout_of(LAPTOP);

const LOW_WINDOW: Layout = Object.freeze({
    bar_bottom: 50,
    controls_top: -16,
    header: { bottom: 189, left: 28, right: 364, top: 20 },
    height: 40,
    script: { bottom: 189, left: 28, right: 672, top: 189 },
    width: 700,
});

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
    assert(goal.framing.path.length > 0, 'the path of the framing is empty');
    assert(boxes.width > 0, 'the page width is not positive');

    const { close_up, framing } = goal;
    const shot = shoot(goal, boxes);
    const { bar, header, script } = boxes;
    const corners = [bar, header];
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

    return [...new Set(covered), ...(halved ? ['a stone partly behind the player or text'] : [])];
}

function find_goals(index: number): readonly Goal[] {
    assert(index < PAGES.length, 'the page index is out of range');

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
    assert(Number.isFinite(x + z), 'the position of the stone is not finite');
    assert(shot.boxes.controls.top > 0, 'the top of the controls is not positive');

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
    assert(Number.isFinite(across + down), 'the position is not finite');
    assert(left < right, 'the width of the box is not positive');
    assert(top < bottom, 'the height of the box is not positive');

    return [across > left, across < right, down > top, down < bottom].every(Boolean);
}

function measure(): Layout {
    return LAYOUT;
}

function place_in({ boxes: { height, width }, look }: Shot, spot: Vector): Pair {
    assert(Math.min(height, width) > 0, 'the page size is not positive');
    assert(look.basis.length === 9, 'the basis does not have 9 elements');
    assert(is_vector(spot), 'the position is not a valid vector');

    const [x, y] = project(look, spot);

    return [(x + 1) * width / 2, (1 - y) * height / 2];
}

function rim_spots(): readonly Vector[] {
    const { glass_center, glass_radius } = MEASURES;

    const spots = Array.from({ length: RIM_SPOTS }, (_, index) => {
        const turn = 2 * Math.PI * index / RIM_SPOTS;

        return add(glass_center, [glass_radius * Math.cos(turn), 0, glass_radius * Math.sin(turn)]);
    });

    const far = spots.map((spot) => Math.abs(distance(spot, glass_center) - glass_radius));
    assert(Math.max(...far) < 1e-9, 'a position is not on the rim');

    return spots;
}

function shoot({ close_up, framing }: Goal, boxes: PageBoxes): Shot {
    assert((close_up?.zoom_max ?? 1) >= 1, 'the maximum zoom is less than 1');
    assert(framing.path.length > 0, 'the path of the framing is empty');
    assert(boxes.width > 0, 'the page width is not positive');

    const aspect = boxes.width / boxes.height;
    const view = find_view(framing, layout_of(boxes));
    const lens = close_up ? move_closer(view, close_up, aspect) : view.lens;

    return { boxes, look: look_through(lens, aspect) };
}

describe.each(RULES)('the picture of %s', (_, index) => {
    const goals = find_goals(index);

    test.each([...PAGE_SIZES])('does not overlap the texts or the controls on %s', (_, boxes) => {
        const covered = goals.flatMap((goal) => {
            const near = goal.close_up ? 'close' : 'wide';

            return find_covered(goal, boxes).map((thing) => `${thing}, step ${goal.step}, ${near}`);
        });

        expect(covered).toEqual([]);
    }, TIMEOUT_MS);

    test.each([...PAGE_SIZES])('is inside the page and above the controls on %s', (_, boxes) => {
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

    test('contains the path in a window that is lower than the bar', () => {
        const { height, width } = LOW_WINDOW;

        for (const { framing } of goals) {
            const { lens } = find_view(framing, LOW_WINDOW);
            const look = look_through(lens, width / height);
            const far = framing.path.flatMap((spot) => project(look, spot).map(Math.abs));

            expect(Math.max(...far)).toBeLessThan(1);
        }
    });
});
