import { assert } from '@/assert';
import { clamp, mix, smooth } from '@/philosophy/engine/easing';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { crawl, type Shell } from '../cast/beetles';
import { hang_on } from '../cast/garlands';
import { gesture, plan_gestures, type Gestures } from '../cast/gestures';
import { flare, hang, OUT, type Kind, type Light } from '../cast/lanterns';
import { MOVES } from '../cast/moves';
import { act, carry, choose_place } from '../cast/party';
import { cut_route } from '../cast/paths';
import { direct } from '../engine/direct';
import { MORNING } from '../engine/moods';
import type { Part } from '../engine/parts';
import type { Now } from '../engine/watch';
import { BAY, breathe, ROPE } from '../sets/harbor';
import { DOOR, HOOK, TOP, TOP_Z, YARD } from '../sets/yard';

const BUMP = 13;
const FAR = 176;
const GLOW = 0.3;
const HOP = 0.18;
const KINDS: readonly Kind[] = Object.freeze(['round', 'oval', 'wide', 'drop', 'round', 'oval']);
const LANTERNS: readonly number[] = Object.freeze([-190, -114, -38, 38, 114, 190]);
const LATER = 0.85;
const NEAR = 58;
const ORDERS: readonly Order[] = Object.freeze(['AABB', 'ABAB', 'ABBA', 'BAAB', 'BABA', 'BBAA']);
const PATH_Z = 14;
const REST = 0.75;
const ROUNDS: readonly Pair[] = Object.freeze([[0, LATER], [LATER, 0], [0, LATER], [0, 0]]);
const ROUND_SECONDS = 3.1;
const RUN = 1.5;
const TICK = 0.46;
const TURN = TICK * 4 + REST;

const TINTS: Readonly<Record<Runner, Vector>> = Object.freeze({
    plum: [1.6, 0.5, 1.1],
    teal: [0.3, 1.4, 1.3],
});

type Runner = Exclude<Shell, 'mite'>;
type Order = 'AABB' | 'ABAB' | 'ABBA' | 'BAAB' | 'BABA' | 'BBAA';

const GESTURES: readonly Gestures[] = Object.freeze([
    plan_gestures([{ film: 'startle', holds: 1.4, since: ROUND_SECONDS * 3 + RUN + 0.2 }], [
        { look: 'low', since: 0.8 },
        { look: 'calm', since: ROUND_SECONDS },
        { look: 'low', since: ROUND_SECONDS * 2 + 0.4 },
        { look: 'worry', since: ROUND_SECONDS * 3 + RUN },
    ]),
    plan_gestures([{ film: 'write', holds: TURN * ORDERS.length, since: 0.4 }]),
]);

export const SCENE = direct({
    always: stand_by,
    area: 'town',
    camera: { focus: [0, 0, 0], tall: 500 },
    camera_narrow: { focus: [0, 0, 0], tall: 940 },
    mood: MORNING,
    set: YARD,
    steps: [
        { lasts: ROUND_SECONDS * ROUNDS.length + 2.4, show: squeeze_in, still: 11.9 },
        { lasts: TURN * ORDERS.length + 3, show: try_orders, still: 6.4 },
    ],
    water: BAY,
});

function enter(shell: Runner, share: number, stuck: boolean, time: number): Part {
    assert(shell in TINTS, 'the shell has no tint');
    assert(share >= 0, 'the progress of the beetle is negative');
    assert(share <= 2, 'the progress of the beetle is greater than 2');
    assert(time >= 0, 'the time is negative');

    const side = shell === 'teal' ? -1 : 1;
    const [walked, inside] = [Math.min(share, 1), Math.max(share - 1, 0)];
    const shake = stuck ? Math.sin(time * 34 + side) * 1.2 : 0;
    const goal = stuck ? BUMP : 0;
    const hop = smooth(1 - HOP, 1, walked) * DOOR[1];

    if (inside >= 1) return {};

    return crawl({
        flip: side > 0,
        lit: 1 - inside * 0.85,
        place: [
            side * mix(FAR, goal, walked) + shake,
            hop,
            mix(PATH_Z, DOOR[2] + 2, walked * walked),
        ],
        shell,
        way: walked * FAR + (stuck ? time * 60 : 0),
    });
}

function find_share(order: Order, who: 'A' | 'B', clock: number): number {
    assert(order.length === 4, 'the order does not have 4 letters');
    assert(who.length === 1, 'the name of the beetle does not have 1 letter');
    assert(Number.isFinite(clock), 'the time of the round is not finite');

    const first = order.indexOf(who);
    const second = order.lastIndexOf(who);
    const check = 1 - NEAR / FAR;
    const came = smooth(0, 1, clamp(clock / TICK - first, 0, 1)) * check;
    const went = smooth(0, 1, clamp(clock / TICK - second, 0, 1)) * (1 - check);
    const calm = order === 'AABB' || order === 'BBAA';
    const inside = calm ? clamp((clock - TICK * (second + 1)) / 0.3, 0, 1) : 0;

    const share = came + went + inside;
    assert(share >= 0, 'the progress of the beetle is negative');

    return share;
}

function light_orders(clock: number, time: number): Part[] {
    assert(clock >= 0, 'the step time is negative');
    assert(time >= 0, 'the time is negative');

    return ORDERS.map((order, index) => {
        const color = order === 'AABB' || order === 'BBAA' ? 'warm' : 'red';
        const light = flare(color, clock - index * TURN - TICK * 4 - GLOW * 0.5);

        return hang_on(ROPE, { ...light, kind: at(KINDS, index), x: at(LANTERNS, index) }, time);
    });
}

function squeeze_in(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const round = Math.min(Math.floor(clock / ROUND_SECONDS), ROUNDS.length - 1);
    const passed = clock - round * ROUND_SECONDS;
    const [teal, plum] = at(ROUNDS, round);
    const stuck = teal === plum;
    const most = stuck ? 1 : 2;
    const jam = passed - RUN - GLOW;
    const calm: Light = round > 0 ? { color: 'warm', share: 1 } : flare('warm', passed - RUN - 0.4);

    return [
        enter('teal', clamp((passed - teal) / RUN, 0, most), stuck && passed > RUN, time),
        enter('plum', clamp((passed - plum) / RUN, 0, most), stuck && passed > RUN, time),
        hang({
            ...stuck && jam > 0 ? flare('red', jam) : calm,
            kind: 'drop',
            place: HOOK,
            time,
        }),
    ];
}

function stand_by(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { time } = now;

    return [
        breathe(time),
        carry(gesture(
            at(GESTURES, now.step),
            now,
            choose_place(now, [-268, 0, 0], [-162, 0, -30]),
        ), time),
        act({
            clock: time,
            ledge: true,
            ...MOVES.look_down,
            place: [-66, TOP, TOP_Z],
            sheet: 'ellie',
        }),
        act({
            clock: time,
            ledge: true,
            ...MOVES.loaf,
            place: [80, TOP, TOP_Z],
            sheet: 'mamas',
        }),
    ];
}

function trace(shell: Runner, share: number): Part {
    assert(shell.length > 0, 'the shell name is empty');
    assert(share >= 0, 'the progress of the beetle is negative');

    const walked = Math.min(share, 1);

    if (walked < 0.02) return {};

    const side = shell === 'teal' ? -1 : 1;

    const route = Array.from({ length: 13 }, (_, index): Pair => {
        const part = index / 12;

        return [side * mix(FAR, BUMP, part), mix(PATH_Z, DOOR[2] + 16, part * part)];
    });

    return {
        trails: [{
            dashed: true,
            points: cut_route(route, walked),
            power: 1.9,
            tint: TINTS[shell],
            wide: 10,
        }],
    };
}

function try_orders(now: Now): Part[] {
    assert(now.time >= now.clock, 'the scene time is less than the step time');

    const { clock, time } = now;
    const round = Math.min(Math.floor(clock / TURN), ORDERS.length - 1);
    const passed = clock - round * TURN;
    const order = at(ORDERS, round);
    const calm = order === 'AABB' || order === 'BBAA';
    const jammed = !calm && passed > TICK * 4;
    const [teal, plum] = [find_share(order, 'A', passed), find_share(order, 'B', passed)];

    return [
        trace('teal', teal),
        trace('plum', plum),
        enter('teal', teal, jammed, time),
        enter('plum', plum, jammed, time),
        hang({ ...OUT, kind: 'drop', place: HOOK, time }),
        ...light_orders(clock, time),
    ];
}
