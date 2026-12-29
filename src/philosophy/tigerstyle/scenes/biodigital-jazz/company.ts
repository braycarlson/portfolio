import { assert } from '@/assert';
import { mix, mix_vector, smooth } from '@/philosophy/engine/easing';
import {
    add,
    at,
    normalize,
    scale,
    subtract,
    VECTOR_UP,
    VECTOR_ZERO,
    type Vector,
} from '@/philosophy/engine/vector';
import { BASIS_STILL, rotate, spin, tilt, turn } from '../../engine/basis';
import { Figure, type Arm, type Curl, type Side, type Stance } from '../../engine/figure';
import { read_tones } from '../../engine/look';
import leader_address from '../control-plane/cast.bin?url';
import leader_layout from '../control-plane/cast.json';
import stagehand_address from '../nouns-and-verbs/cast.bin?url';
import stagehand_layout from '../nouns-and-verbs/cast.json';
import singer_address from '../simplicity-and-elegance/cast.bin?url';
import singer_layout from '../simplicity-and-elegance/cast.json';
import pair_address from '../zero-copy/pair.bin?url';
import pair_layout from '../zero-copy/pair.json';
import type { Cast } from '../../engine/cast';
import type { Library } from '../../engine/library';
import type { Player, Stage } from './stage';

export const BOWS_LONG = 7.4;

const AWAY: Vector = Object.freeze([0, 0, 400] as const);
const CENTRE = 12.2;
const ELBOW = -0.3;
const GAP = 3.75;

const CURLS_CLASPED: readonly Curl[] = Object.freeze([
    [18, 30, 18, 0],
    [40, 52, 30, 0],
    [42, 54, 30, 0],
    [44, 54, 32, 0],
    [46, 56, 32, 0],
]);

const LEADER = read_tones([
    'fff3dc',
    'ffc637',
    'ff5d4a',
    'ffcfa6',
    'a9c0ff',
    '3f6dff',
    'b48cff',
    '0b0a14',
]);

const PAIR = read_tones([
    'b79cff',
    'fff0dc',
    'ff6a52',
    'ffcfb4',
    'ffc24a',
    '6a45c8',
    'ff4d4d',
    'ff7a3c',
]);

const SINGER = read_tones([
    'fff0dc',
    'ff3b4e',
    'ff6a52',
    'ffc24a',
    '6ff0c0',
    'ff8fc4',
    'a07bff',
    'c0303c',
]);

const STAGEHAND = read_tones([
    'fff0d6',
    '1f9a92',
    'ff7a3c',
    '3fdccb',
    'f2b035',
    'ffcf9e',
    '05070c',
    'dcff5e',
]);

interface Follower {
    readonly bone: string;
    readonly from: string;
    readonly loose: number;
    readonly pivot: Vector;
}

const FOLLOWERS: readonly Follower[] = Object.freeze([
    { bone: 'jaw', from: 'Head', loose: 0, pivot: [0, 14, 0] },
    { bone: 'tails', from: 'Hips', loose: 0.8, pivot: [0, 10.2, -0.9] },
] as const);

const KNEE: Vector = Object.freeze([0, 4.4, 0.3] as const);
const WORN = Object.freeze(['b_skirt', 'hem', 'knee'] as const);

interface Member {
    readonly cast: Cast;
    readonly figure: Figure;
    readonly groups: readonly string[];
    readonly heels: number;
    readonly hidden: readonly string[];
    readonly props: readonly string[];
    readonly skirt: string;
}

interface Bow {
    readonly down: number;
    readonly up: number;
}

interface Hold {
    readonly angle: number;
    readonly place: Vector;
}

export class Company {
    public readonly casts: readonly Cast[];
    private readonly members: readonly Member[];

    private constructor(members: readonly Member[]) {
        assert(members.length > 1, 'the company has fewer than 2 members');

        this.casts = [...new Set(members.map((member) => member.cast))];
        this.members = members;
    }

    public static async load(library: Library, stage: Stage): Promise<Company> {
        assert(library !== null, 'the library is null');
        assert(stage.players.length === 5, 'the stage does not have 5 players');

        const [leader, pair, singer, stagehand] = await Promise.all([
            library.load(leader_layout, leader_address),
            library.load(pair_layout, pair_address),
            library.load(singer_layout, singer_address),
            library.load(stagehand_layout, stagehand_address),
        ]);
        const [drummer, bassist, pianist, saxophonist, trumpeter] = stage.players.map(read_player);
        assert(drummer !== undefined, 'the drummer is missing');
        assert(bassist !== undefined, 'the bassist is missing');
        assert(pianist !== undefined, 'the pianist is missing');
        assert(saxophonist !== undefined, 'the saxophonist is missing');
        assert(trumpeter !== undefined, 'the trumpeter is missing');

        leader.dye(LEADER);
        pair.dye(PAIR);
        singer.dye(SINGER);
        stagehand.dye(STAGEHAND);

        return new Company([
            pianist,
            { ...create_guest(pair, 'b_', ['woman', 'skirt']), heels: 0.36, skirt: 'b_skirt' },
            create_guest(pair, 'a_', ['man']),
            trumpeter,
            {
                ...create_guest(singer, '', ['her', 'gown', 'front']),
                heels: 0.75,
                hidden: [
                    'profile',
                    ...singer.layout.groups.filter((group) => group.startsWith('drop')),
                ],
            },
            create_guest(leader, '', ['leader']),
            drummer,
            saxophonist,
            create_guest(stagehand, '', ['hand']),
            bassist,
        ]);
    }

    public bow(time: number, light: number): void {
        assert(Number.isFinite(time), 'the time is not finite');
        assert(light >= 0, 'the light level is negative');

        const { members } = this;
        const bows = members.map((_, index) => read_bow(time - read_lag(index)));
        const shoulders = members.map((member, index) => (
            read_shoulder(member, index, at(bows, index))
        ));
        const holds = Array.from({ length: members.length + 1 }, (_, index) => {
            const [left, right] = [Math.max(0, index - 1), Math.min(members.length - 1, index)];

            return this.read_hold(left, right, bows, shoulders);
        });

        for (const cast of this.casts) cast.put(VECTOR_ZERO, 0);

        for (const [index, member] of members.entries()) {
            const lit = smooth(0.5, 1.4, time + 1.2 - read_lag(index) * 1.6);
            this.pose(index, time, at(bows, index), [at(holds, index), at(holds, index + 1)]);

            for (const group of member.groups) {
                member.cast.level(group, { cover: 1, grown: 1, light: light * lit });
            }

            for (const group of member.hidden) member.cast.level(group, { cover: 0 });
        }
    }

    private pose(index: number, time: number, bow: Bow, holds: readonly Hold[]): void {
        assert(index >= 0, 'the member index is negative');
        assert(Number.isFinite(time), 'the time is not finite');
        assert(bow.down <= 1, 'the depth of the bow is greater than 1');
        assert(holds.length === 2, 'the member does not have 2 hand positions');

        const member = at(this.members, index);
        const { cast, figure } = member;
        figure.put(read_place(index), read_yaw(index));

        for (const prop of member.props) cast.move(prop, BASIS_STILL, AWAY);

        figure.pose({
            ...read_stance(member, index, time, bow),
            arms: {
                Left: read_arm(figure, 'Left', at(holds, 1), bow),
                Right: read_arm(figure, 'Right', at(holds, 0), bow),
            },
        });
        this.trail(member, index);

        if (member.skirt) figure.drape(member.skirt, BASIS_STILL);
    }

    private read_hold(
        left: number,
        right: number,
        bows: readonly Bow[],
        shoulders: readonly Vector[],
    ): Hold {
        assert(left <= right, 'the left index is greater than the right index');
        assert(bows.length === shoulders.length, 'the numbers of bows and shoulders differ');
        assert(shoulders.length > right, 'the right index is out of range');

        const free = left === right;
        const [one, two] = [at(bows, left), at(bows, right)];
        const angle = (read_angle(one) + read_angle(two)) / 2;
        const up = (one.up + two.up) / 2;
        const down = (one.down + two.down) / 2;
        const middle = mix_vector(at(shoulders, left), at(shoulders, right), 0.5);
        const outside = left === 0 ? -1 : 1;
        const aside = free ? outside * (GAP / 2 + 0.2 + 1.7 * up - 0.4 * down) : 0;
        const reach = 4.7 + 0.75 * up + 0.1 * down;
        const turned = angle * Math.PI / 180;

        return {
            angle,
            place: add(middle, [
                aside,
                -Math.cos(turned) * reach,
                Math.sin(turned) * reach,
            ]),
        };
    }

    private trail({ cast, props }: Member, index: number): void {
        assert(cast.layout.bones.length > 0, 'the list of bones is empty');
        assert(props.length < cast.layout.bones.length, 'all bones of the member are props');
        assert(index >= 0, 'the member index is negative');

        for (const { bone, from, loose, pivot } of FOLLOWERS) {
            if (!cast.layout.bones.includes(bone)) continue;

            const { shift, turned } = cast.read(from);
            const bent = Math.asin(Math.max(-1, Math.min(1, -turned[2][1]))) * 180 / Math.PI;
            const hangs = turn(turned, tilt(-bent * loose));
            cast.pin(bone, hangs, pivot, add(rotate(turned, pivot), shift));
        }

        if (!cast.layout.bones.includes('hem')) return;

        const { shift, turned } = cast.read('Hips');
        const from = add(rotate(turned, KNEE), shift);
        const upright = spin(VECTOR_UP, read_yaw(index));
        const floor = add(rotate(upright, KNEE), read_place(index));
        cast.pin('hem', upright, KNEE, floor);
        cast.pin('knee', upright, KNEE, mix_vector(from, floor, 0.5));
    }
}

function create_guest(cast: Cast, prefix: string, groups: readonly string[]): Member {
    assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
    assert(typeof prefix === 'string', 'the prefix is not a string');
    assert(groups.length > 0, 'the list of groups is empty');

    const own = new Set([
        ...cast.layout.rigs.flatMap((rig) => rig.names.map((name) => rig.prefix + name)),
        ...FOLLOWERS.map(({ bone }) => bone),
        ...WORN,
    ]);
    const props = cast.layout.bones.filter((bone) => !own.has(bone));
    const figure = new Figure(cast, prefix);

    return { cast, figure, groups, heels: 0, hidden: [], props, skirt: '' };
}

function read_angle({ down, up }: Bow): number {
    assert(down >= 0, 'the depth of the bow is negative');
    assert(up >= 0, 'the lift of the arms is negative');

    const angle = 7 + 163 * up - 30 * down;
    assert(Number.isFinite(angle), 'the angle of the arm is not finite');

    return angle;
}

function read_arm(figure: Figure, side: Side, { angle, place }: Hold, bow: Bow): Arm {
    assert(figure !== null, 'the figure is null');
    assert(side.length > 0, 'the side is empty');
    assert(Number.isFinite(angle), 'the angle of the arm is not finite');
    assert(place.length === 3, 'the hand position does not have 3 coordinates');
    assert(bow.up <= 1, 'the lift of the arms is greater than 1');

    const hand = side === 'Left' ? 1 : -1;
    const turned = angle * Math.PI / 180;
    const [sine, cosine] = [Math.sin(turned), Math.cos(turned)];
    const palm: Vector = [0, -sine * hand, -cosine * hand];
    const pole: Vector = [hand * mix(0.8, ELBOW, bow.up), -sine, -cosine];

    return {
        curls: CURLS_CLASPED,
        palm: figure.toward(palm),
        place: figure.near(subtract(place, scale(palm, 0.17))),
        pole: figure.toward(normalize(pole)),
        spread: 1,
        thumb: [20, 0],
        way: figure.toward([0, -cosine, sine]),
    };
}

function read_bow(time: number): Bow {
    assert(Number.isFinite(time), 'the time is not finite');

    if (time < 0) return { down: 0, up: 0 };

    const clock = time % BOWS_LONG;

    return {
        down: smooth(1.95, 2.85, clock) * (1 - smooth(3.9, 5.1, clock)),
        up: smooth(0, 0.85, clock) * (1 - smooth(1.8, 2.55, clock)),
    };
}

function read_lag(index: number): number {
    assert(index >= 0, 'the member index is negative');

    const lag = Math.abs(index - 4.5) * 0.07;
    assert(lag >= 0, 'the delay of the bow is negative');

    return lag;
}

function read_place(index: number): Vector {
    assert(index >= 0, 'the member index is negative');
    assert(GAP > 0, 'the gap between the members is not positive');

    return [CENTRE + (index - 4.5) * GAP, 0, index % 2 === 0 ? 5.2 : 6.3];
}

function read_player({ cast, figure }: Player): Member {
    assert(cast.layout.rigs !== undefined, 'the cast has no rigs');
    assert(figure !== null, 'the figure is null');

    const [rig] = cast.layout.rigs;
    assert(rig !== undefined, 'the first rig is missing');

    const piano = cast.layout.groups.includes('keys');
    const props = cast.layout.bones.filter((bone) => (
        !rig.names.includes(bone) && (piano || bone !== 'world')
    ));

    return { cast, figure, groups: ['player'], heels: 0, hidden: [], props, skirt: '' };
}

function read_shoulder({ figure, heels }: Member, index: number, { down, up }: Bow): Vector {
    assert(figure !== null, 'the figure is null');
    assert(heels >= 0, 'the height of the heels is negative');
    assert(index >= 0, 'the member index is negative');
    assert(down >= 0, 'the depth of the bow is negative');
    assert(up >= 0, 'the lift of the arms is negative');

    const [, low] = figure.rest('Hips');
    const [, high] = figure.rest('LeftArm');
    const leant = (50 * down - 9 * up) * Math.PI / 180;
    const long = high - low;

    return add(read_place(index), [
        0,
        low + heels - 0.3 * down + Math.cos(leant) * long,
        0.1 - 1.4 * down + Math.sin(leant) * long,
    ]);
}

function read_stance(
    { figure, heels }: Member,
    index: number,
    time: number,
    { down, up }: Bow,
): Omit<Stance, 'arms'> {
    assert(figure !== null, 'the figure is null');
    assert(heels >= 0, 'the height of the heels is negative');
    assert(index >= 0, 'the member index is negative');
    assert(Number.isFinite(time), 'the time is not finite');
    assert(down >= 0, 'the depth of the bow is negative');
    assert(up >= 0, 'the lift of the arms is negative');

    const [, high] = figure.rest('Hips');
    const [, low] = figure.rest('LeftFoot');
    const calm = (1 - up) * (1 - down);
    const breath = Math.sin(time * 1.3 + index) * 0.7;
    const sway = Math.sin(time * 1.6 + index * 0.2);
    const looks = Math.sin(time * 0.9 + index * 2.1) * 13 * calm;
    const wide = heels > 0 ? 0.62 : 0.95;
    const toes = heels > 0 ? -24 : 0;

    return {
        chest: [
            tilt(12 * down - 3 * up + breath, 0, sway * 0.6),
            tilt(12 * down - 4 * up, 0, sway * 0.4),
            tilt(10 * down - 4 * up),
        ],
        head: [
            tilt(4 - 4 * up + 3 * down, looks * 0.3),
            tilt(2 - 3 * up + 4 * down, looks * 0.3),
            tilt(2 - 4 * up + 6 * down, looks * 0.4, sway * calm),
        ],
        hips: tilt(26 * down - 1, 0, sway * 0.5),
        legs: {
            Left: { ankle: [wide, low + heels, 0.2], pole: [0.2, 0, 1], toes, yaw: 11 },
            Right: { ankle: [-wide, low + heels, -0.1], pole: [-0.2, 0, 1], toes, yaw: -13 },
        },
        place: [sway * 0.14, high + heels - 0.07 - 0.25 * down, -0.62 - 1.5 * down],
        shoulders: { Left: tilt(0, 0, 13 * up), Right: tilt(0, 0, -13 * up) },
    };
}

function read_yaw(index: number): number {
    assert(index >= 0, 'the member index is negative');

    const yaw = (4.5 - index) * 1.5 + (index % 3 - 1) * 2;
    assert(Math.abs(yaw) < 60, 'the yaw is not between -60 and 60 degrees');

    return yaw;
}
