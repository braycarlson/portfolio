import { clamp, mix, mix_vector } from '@/explainers/engine/easing';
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
    type Pair,
    type Vector,
} from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import {
    aim,
    align,
    BASIS_STILL,
    bend,
    blend,
    flip,
    is_basis,
    rotate,
    spin,
    turn,
    type Basis,
} from './basis';
import type { Cast } from './cast';

const ACROSS: Vector = Object.freeze([1, 0, 0] as const);
const ARM_GIVE = 0.05;
const ARM_PARTS = Object.freeze(['Arm', 'Finger', 'ForeArm', 'Hand', 'Twist'] as const);
const FINGERS = 5;
const FOLLOWS = 0.78;
const GRASP_TURNS = 4;
const JOINTS = 3;
const LEG_FIRM = 0.996;
const PITCH_LEAST = -44;
const PITCH_MOST = 88;
const SIDEWAYS_MOST = 28;
const TWIST_SHARE = 0.45;

export type Curl = readonly [number, number, number, number];
export type Side = 'Left' | 'Right';

export interface Arm {
    readonly curls: readonly Curl[];
    readonly palm: Vector;
    readonly place: Vector;
    readonly pole: Vector;
    readonly spread: number;
    readonly thumb: Pair;
    readonly way: Vector;
}

export interface Leg {
    readonly ankle: Vector;
    readonly pole: Vector;
    readonly toes: number;
    readonly yaw: number;
}

export interface Torso {
    readonly chest: readonly [Basis, Basis, Basis];
    readonly head: readonly [Basis, Basis, Basis];
    readonly hips: Basis;
    readonly place: Vector;
    readonly shoulders: Readonly<Record<Side, Basis>>;
}

export interface Stance extends Torso {
    readonly arms: Readonly<Record<Side, Arm>>;
    readonly legs: Readonly<Record<Side, Leg>>;
}

export interface Bar {
    readonly inward: Vector;
    readonly place: Vector;
    readonly way: Vector;
}

export interface Grip {
    readonly back: number;
    readonly curls: readonly Curl[];
    readonly depth: number;
    readonly spread: number;
    readonly thumb: Pair;
    readonly tilt: number;
}

export type Held = Omit<Arm, 'pole'>;
export type Pointed = Pick<Arm, 'curls' | 'palm' | 'spread' | 'way'>;

interface Dip {
    readonly deep: number;
    readonly hinge: Vector;
    readonly palm: Vector;
}

interface Hand {
    readonly palm: Vector;
    readonly size: number;
    readonly way: Vector;
}

export interface Rig {
    readonly hands: Readonly<Record<Side, Hand>>;
    readonly hinges: readonly Vector[];
    readonly names: readonly string[];
    readonly parents: readonly number[];
    readonly prefix: string;
    readonly rest: readonly Vector[];
    readonly tips: readonly Vector[];
}

export interface Touch {
    readonly bent: Pair;
    readonly finger: number;
    readonly goal: Vector;
    readonly pad: number;
}

interface Bent {
    readonly pole: Vector;
    readonly wrist: Vector;
}

interface Fold {
    readonly end: Vector;
    readonly from: Vector;
    readonly joint: Vector;
    readonly lower: Vector;
    readonly upper: Vector;
}

interface Joint {
    readonly place: Vector;
    readonly turned: Basis;
}

interface Swing {
    readonly out: Vector;
    readonly shoulder: Vector;
}

const SIDES = Object.freeze(['Left', 'Right'] as const);

export class Figure {
    private readonly cast: Cast;
    private readonly index: ReadonlyMap<string, number>;
    private readonly rig: Rig;
    private readonly joints = new Map<string, Joint>();
    private root: Joint = Object.freeze({
        place: Object.freeze([0, 0, 0] as const),
        turned: BASIS_STILL,
    });

    constructor(cast: Cast, prefix = '') {
        assert(cast.layout.bones.length > 0, 'the cast has no bones');
        assert(typeof prefix === 'string', 'a player is told apart by a name');

        const rig = cast.layout.rigs?.find((other) => other.prefix === prefix);
        assert(rig !== undefined, `the cast has no player called ${prefix}`);

        this.cast = cast;
        this.rig = rig;
        this.index = new Map(rig.names.map((name, index) => [name, index]));
    }

    public pose(stance: Stance): void {
        assert(is_vector(stance.place), 'a player stands somewhere');

        this.bow(stance);

        for (const side of SIDES) {
            this.reach(side, stance.arms[side]);
            this.stand(side, stance.legs[side]);
        }

        for (const name of this.joints.keys()) this.pin(name);
    }

    public bow({ chest, head, hips, place, shoulders }: Torso): void {
        assert(is_basis(...chest), 'a back bends by three turns');
        assert(is_basis(...head), 'a neck bends by three turns');
        assert(is_basis(hips), 'the hips turn');
        assert(is_vector(place), 'a player stands somewhere');
        assert(is_basis(shoulders.Left, shoulders.Right), 'both shoulders turn');

        this.joints.set('Hips', { place, turned: hips });

        for (const [index, name] of (['LowerBack', 'Spine', 'Spine1'] as const).entries()) {
            this.follow(name, at(chest, index));
        }

        for (const [index, name] of (['Neck', 'Neck1', 'Head'] as const).entries()) {
            this.follow(name, at(head, index));
        }

        for (const side of SIDES) {
            this.follow(`${side}Shoulder`, shoulders[side]);
            this.follow(`${side}Arm`, BASIS_STILL);
        }
    }

    public drape(skirt: string, swung: Basis): void {
        assert(skirt.length > 0, 'a skirt has a name');
        assert(is_basis(swung), 'a skirt swings by a turn');

        const hips = this.joint('Hips');
        const waist = this.cast.read_rest(skirt);
        const from = add(hips.place, rotate(hips.turned, subtract(waist, this.rest('Hips'))));
        const knees = mix_vector(this.where('LeftLeg'), this.where('RightLeg'), 0.5);
        const rested = mix_vector(this.rest('LeftLeg'), this.rest('RightLeg'), 0.5);
        const hung = turn(
            aim(subtract(from, knees), rotate(hips.turned, ACROSS)),
            flip(aim(subtract(waist, rested), ACROSS)),
        );

        const { place, turned } = this.root;
        this.cast.pin(
            skirt,
            turn(turned, turn(hung, swung)),
            waist,
            add(place, rotate(turned, from)),
        );
    }

    public find_elbow(side: Side, wrist: Vector, pole: Vector): Vector {
        assert(side.length > 0, 'an arm is left or right');
        assert(is_vector(pole, wrist), 'an arm reaches somewhere');
        assert(this.joints.size > 0, 'a player stands before it reaches');

        return this.fold(side, this.where(`${side}Arm`), { pole, wrist }).joint;
    }

    public grasp(side: Side, grips: readonly Grip[], bar: Bar, pole: Vector): Arm {
        assert(side.length > 0, 'a hand is left or right');
        assert(grips.length > 1, 'a hand that follows its arm changes its grip');
        assert(is_vector(bar.inward, bar.place, bar.way), 'a hand holds something somewhere');
        assert(is_vector(pole), 'an elbow points somewhere');

        const from = this.joints.get(`${side}Arm`)?.place ?? this.rest(`${side}Arm`);
        const thumb = scale(normalize(bar.way), side === 'Left' ? -1 : 1);
        let held = this.hold(side, at(grips, 0), bar);

        for (let turn = 0; turn < GRASP_TURNS; turn += 1) {
            const wrist = this.find_wrist(side, held);
            const { end, joint } = this.fold(side, from, { pole, wrist });
            const along = normalize(subtract(end, joint));
            const steep = Math.asin(clamp(dot(along, thumb), -1, 1)) * 180 / Math.PI;
            const inward = cross(bar.way, along);
            assert(length(inward) > 0, 'an arm does not lie along what it holds');

            held = this.hold(side, pick_grip(grips, -steep * FOLLOWS), { ...bar, inward });
        }

        return { ...held, pole };
    }

    public hold(side: Side, grip: Grip, { inward, place, way }: Bar): Held {
        assert(side.length > 0, 'a hand is left or right');
        assert(grip.curls.length === FINGERS, 'a hand has five fingers');
        assert(is_vector(inward, place, way), 'a hand holds something somewhere');

        const { size } = this.rig.hands[side];
        const palm = normalize(subtract(inward, scale(way, dot(inward, way) / dot(way, way))));
        const tilt = grip.tilt * (side === 'Left' ? -1 : 1);
        const ahead = normalize(cross(palm, rotate(spin(palm, tilt), way)));
        const over = scale(palm, -grip.depth * size);

        return {
            curls: grip.curls,
            palm,
            place: add(place, add(scale(ahead, size * (1 - grip.back)), over)),
            spread: grip.spread,
            thumb: grip.thumb,
            way: ahead,
        };
    }

    public move_arm(side: Side, arm: Arm): void {
        assert(side.length > 0, 'an arm is left or right');
        assert(is_vector(arm.place), 'an arm reaches somewhere');
        assert(this.joints.size > 0, 'a player stands before it reaches');

        this.reach(side, arm);

        for (const name of this.joints.keys()) {
            if (ARM_PARTS.some((part) => name.startsWith(side + part))) this.pin(name);
        }
    }

    public near(place: Vector): Vector {
        assert(is_vector(place), 'a place is somewhere');

        return rotate(flip(this.root.turned), subtract(place, this.root.place));
    }

    public point(side: Side, pointed: Pointed, finger: number, goal: Vector): Vector {
        assert(side.length > 0, 'a hand is left or right');
        assert(is_vector(pointed.palm, pointed.way), 'a hand points somewhere');
        assert(finger > 0, 'a thumb does not point');
        assert(is_vector(goal), 'a finger touches something somewhere');

        const { palm, size, way } = this.rig.hands[side];
        const hand = side === 'Left' ? 1 : -1;
        const turned = turn(aim(pointed.way, pointed.palm), flip(aim(way, palm)));
        const curl = at(pointed.curls, finger);
        const fan = spin(palm, ((finger - 2) * pointed.spread + at(curl, JOINTS)) * hand);
        const wrist = this.rest(`${side}Hand`);
        const knuckle = subtract(this.rest(`${side}Finger${finger + 1}1`), wrist);
        const tip = add(knuckle, rotate(fan, this.read_tip(side, finger, curl)));

        return add(subtract(goal, rotate(turned, tip)), scale(normalize(pointed.way), size));
    }

    public put(place: Vector, degrees: number): void {
        assert(is_vector(place), 'a player stands somewhere');
        assert(Number.isFinite(degrees), 'a player faces somewhere');

        this.root = { place, turned: spin([0, 1, 0], degrees) };
    }

    public read_hand(side: Side): number {
        assert(side.length > 0, 'a hand is left or right');

        const { size } = this.rig.hands[side];
        assert(size > 0, 'a hand has a size');

        return size;
    }

    public read_highest(place: Vector, legs: Stance['legs']): number {
        assert(is_vector(place), 'a player stands somewhere');
        assert(is_vector(legs.Left.ankle, legs.Right.ankle), 'both feet are somewhere');

        return Math.min(...SIDES.map((side) => {
            const [hip, knee, foot] = [
                this.rest(`${side}UpLeg`),
                this.rest(`${side}Leg`),
                this.rest(`${side}Foot`),
            ];
            const { ankle } = legs[side];
            const long = (distance(hip, knee) + distance(knee, foot)) * LEG_FIRM;
            const socket = subtract(hip, this.rest('Hips'));
            const [x, , z] = subtract(ankle, add(place, socket));

            return ankle[1] - socket[1] + Math.sqrt(Math.max(0, long ** 2 - x ** 2 - z ** 2));
        }));
    }

    public rest(name: string): Vector {
        assert(name.length > 0, 'a joint has a name');

        const index = this.index.get(name);
        assert(index !== undefined, `the player has no joint called ${name}`);

        return at(this.rig.rest, index);
    }

    public touch(side: Side, held: Held, { bent, finger, goal, pad }: Touch): Curl {
        assert(side.length > 0, 'a hand is left or right');
        assert(is_vector(held.palm, held.place, held.way), 'a hand is somewhere');
        assert(bent.every(Number.isFinite), 'a finger bends by an angle');
        assert(finger < FINGERS, 'a hand has five fingers');
        assert(is_vector(goal), 'a finger touches something somewhere');
        assert(pad >= 0, 'a finger is never thinner than nothing');

        const { palm, size, way } = this.rig.hands[side];
        const hand = side === 'Left' ? 1 : -1;
        const turned = turn(aim(held.way, held.palm), flip(aim(way, palm)));
        const wrist = subtract(held.place, scale(normalize(held.way), size));
        const near = add(
            rotate(flip(turned), subtract(goal, wrist)),
            this.rest(`${side}Hand`),
        );
        const opposed = finger === 0 ? spin(way, held.thumb[0] * hand) : BASIS_STILL;
        const reach = subtract(near, this.rest(`${side}Finger${finger + 1}1`));
        assert(dot(reach, way) > 0, 'a finger touches what lies ahead of its knuckle');

        const deep = dot(reach, palm) - pad;
        const [second, third] = bent;
        const hinge = at(this.rig.hinges, read_slot(side, finger) * JOINTS);
        const straight = this.read_tip(side, finger, [0, second, third, 0]);
        const pitch = read_pitch(straight, { deep, hinge, palm: rotate(flip(opposed), palm) });
        const tip = rotate(opposed, rotate(spin(hinge, pitch), straight));
        const across = read_angle(tip, reach, palm);
        const most = finger === 0 ? SIDEWAYS_MOST * 2 : SIDEWAYS_MOST;

        return [pitch, second, third, clamp(across, -most, most) * hand];
    }

    public swing(side: Side, from: Arm, to: Arm, share: number): Arm {
        assert(side.length > 0, 'an arm is left or right');
        assert(is_vector(from.place, to.place), 'both arms reach somewhere');
        assert(share >= 0, 'a share is never negative');
        assert(share <= 1, 'a share is never more than one');

        const name = `${side}Arm`;
        const shoulder = this.joints.get(name)?.place ?? this.rest(name);
        const out: Vector = [side === 'Left' ? 0.8 : -0.8, 0, 0.6];

        return {
            ...mix_arms(from, to, share),
            place: swing_hand(from.place, to.place, share, { out, shoulder }),
        };
    }

    public toward(way: Vector): Vector {
        assert(is_vector(way), 'a direction points somewhere');

        return rotate(flip(this.root.turned), way);
    }

    public where(name: string): Vector {
        assert(name.length > 0, 'a joint has a name');

        return this.joint(name).place;
    }

    private curl(side: Side, { curls, spread, thumb }: Arm): void {
        assert(side.length > 0, 'a hand is left or right');
        assert(curls.length === FINGERS, 'a hand has five fingers');
        assert(Number.isFinite(spread), 'the fingers are spread by an angle');
        assert(thumb.length === 2, 'a thumb turns two ways');

        const { palm, way } = this.rig.hands[side];
        const hand = side === 'Left' ? 1 : -1;
        const opposed = spin(way, thumb[0] * hand);

        for (let finger = 0; finger < FINGERS; finger += 1) {
            const sideways = at(at(curls, finger), JOINTS);
            const apart = finger === 0 ? thumb[1] : (finger - 2) * spread;
            const fanned = spin(palm, (apart + sideways) * hand);
            const fan = finger === 0 ? turn(fanned, opposed) : fanned;

            for (let joint = 0; joint < JOINTS; joint += 1) {
                const hinge = at(this.rig.hinges, read_slot(side, finger) * JOINTS + joint);
                const bent = spin(hinge, at(at(curls, finger), joint));
                const name = `${side}Finger${finger + 1}${joint + 1}`;
                this.follow(name, joint === 0 ? turn(fan, bent) : bent);
            }
        }
    }

    private find_wrist(side: Side, { place, way }: Held): Vector {
        assert(side.length > 0, 'a hand is left or right');
        assert(is_vector(place, way), 'a hand reaches somewhere');

        return subtract(place, scale(way, this.rig.hands[side].size));
    }

    private fold(side: Side, from: Vector, { pole, wrist }: Bent): Fold {
        assert(side.length > 0, 'an arm is left or right');
        assert(is_vector(from, pole, wrist), 'an arm reaches from somewhere to somewhere');

        const [shoulder, elbow, hand] = [
            this.rest(`${side}Arm`),
            this.rest(`${side}ForeArm`),
            this.rest(`${side}Hand`),
        ];
        const upper = subtract(elbow, shoulder);
        const lower = subtract(hand, elbow);
        const limb = { give: ARM_GIVE, lower: length(lower), pole, upper: length(upper) };

        return { ...bend(from, wrist, limb), from, lower, upper };
    }

    private follow(name: string, local: Basis): void {
        assert(name.length > 0, 'a joint has a name');
        assert(is_basis(local), 'a joint has a turn');

        const index = this.index.get(name);
        assert(index !== undefined, `the player has no joint called ${name}`);

        const parent = at(this.rig.names, at(this.rig.parents, index));
        const { place, turned } = this.joint(parent);
        const reach = subtract(this.rest(name), this.rest(parent));

        this.joints.set(name, {
            place: add(place, rotate(turned, reach)),
            turned: turn(turned, local),
        });
    }

    private joint(name: string): Joint {
        assert(name.length > 0, 'a joint has a name');

        const joint = this.joints.get(name);
        assert(joint !== undefined, `the joint ${name} was never placed`);

        return joint;
    }

    private pin(name: string): void {
        assert(name.length > 0, 'a joint has a name');

        const { place, turned } = this.joint(name);
        this.cast.pin(
            this.rig.prefix + name,
            turn(this.root.turned, turned),
            this.rest(name),
            add(this.root.place, rotate(this.root.turned, place)),
        );
    }

    private reach(side: Side, arm: Arm): void {
        assert(side.length > 0, 'an arm is left or right');
        assert(is_vector(arm.palm, arm.place, arm.pole, arm.way), 'an arm reaches somewhere');

        const { palm, way } = this.rig.hands[side];
        this.follow(`${side}Arm`, BASIS_STILL);

        const wrist = this.find_wrist(side, arm);
        const fold = this.fold(side, this.where(`${side}Arm`), { pole: arm.pole, wrist });
        const { end, from, joint, lower, upper } = fold;
        const first = cross(upper, lower);
        const hinge = cross(subtract(joint, from), subtract(end, joint));
        const high = turn(aim(subtract(joint, from), hinge), flip(aim(upper, first)));
        const low = turn(aim(subtract(end, joint), hinge), flip(aim(lower, first)));
        const held = turn(aim(arm.way, arm.palm), flip(aim(way, palm)));
        const along = rotate(held, lower);
        const rolled = turn(align(along, subtract(end, joint)), held);
        this.joints.set(`${side}Arm`, { place: from, turned: high });
        this.joints.set(`${side}ForeArm`, { place: joint, turned: low });
        this.joints.set(`${side}Twist`, {
            place: joint,
            turned: blend(low, rolled, TWIST_SHARE),
        });
        this.joints.set(`${side}Hand`, { place: end, turned: held });
        this.curl(side, arm);
    }

    private read_tip(side: Side, finger: number, curl: Curl): Vector {
        assert(side.length > 0, 'a hand is left or right');
        assert(finger < FINGERS, 'a hand has five fingers');
        assert(curl.every(Number.isFinite), 'a finger bends by an angle');

        const slot = read_slot(side, finger);
        const name = `${side}Finger${finger + 1}`;
        const joints = [this.rest(`${name}1`), this.rest(`${name}2`), this.rest(`${name}3`)];
        const ends = [...joints, at(this.rig.tips, slot)];
        let turned = BASIS_STILL;
        let tip: Vector = [0, 0, 0];

        for (let joint = 0; joint < JOINTS; joint += 1) {
            const hinge = at(this.rig.hinges, slot * JOINTS + joint);
            turned = turn(turned, spin(hinge, at(curl, joint)));
            tip = add(tip, rotate(turned, subtract(at(ends, joint + 1), at(ends, joint))));
        }

        return tip;
    }

    private stand(side: Side, { ankle, pole, toes, yaw }: Leg): void {
        assert(side.length > 0, 'a leg is left or right');
        assert(is_vector(ankle, pole), 'a leg stands somewhere');
        assert(Number.isFinite(toes), 'the toes point somewhere');
        assert(Number.isFinite(yaw), 'a foot points somewhere');

        const [hip, knee, foot, toe] = [
            this.rest(`${side}UpLeg`),
            this.rest(`${side}Leg`),
            this.rest(`${side}Foot`),
            this.rest(`${side}ToeBase`),
        ];
        this.follow(`${side}UpLeg`, BASIS_STILL);

        const from = this.where(`${side}UpLeg`);
        const upper = subtract(knee, hip);
        const lower = subtract(foot, knee);
        const limb = { give: 0, lower: length(lower), pole, upper: length(upper) };
        const { end, joint } = bend(from, ankle, limb);
        const across = cross([0, 1, 0], pole);
        const high = turn(aim(subtract(joint, from), across), flip(aim(upper, [1, 0, 0])));
        const low = turn(aim(subtract(end, joint), across), flip(aim(lower, [1, 0, 0])));
        const lean = side === 'Left' ? -12 : 12;
        const pointed = turn(spin([0, 1, 0], yaw), spin([1, 0, 0], -toes));
        const flat = turn(pointed, spin([0, 1, 0], lean));
        this.joints.set(`${side}UpLeg`, { place: from, turned: high });
        this.joints.set(`${side}Leg`, { place: joint, turned: low });
        this.joints.set(`${side}Foot`, { place: end, turned: flat });
        this.joints.set(`${side}ToeBase`, {
            place: add(end, rotate(flat, subtract(toe, foot))),
            turned: flat,
        });
    }
}

export function mix_arms(from: Arm, to: Arm, share: number): Arm {
    assert(is_vector(from.place, to.place), 'both arms reach somewhere');
    assert(share >= 0, 'a share is never negative');
    assert(share <= 1, 'a share is never more than one');

    return {
        curls: mix_curls(from.curls, to.curls, share),
        palm: normalize(mix_vector(from.palm, to.palm, share)),
        place: mix_vector(from.place, to.place, share),
        pole: mix_vector(from.pole, to.pole, share),
        spread: mix(from.spread, to.spread, share),
        thumb: [
            mix(from.thumb[0], to.thumb[0], share),
            mix(from.thumb[1], to.thumb[1], share),
        ],
        way: normalize(mix_vector(from.way, to.way, share)),
    };
}

export function mix_curls(
    from: readonly Curl[],
    to: readonly Curl[],
    share: number,
): readonly Curl[] {
    assert(from.length === to.length, 'the two hands have as many fingers');
    assert(from.length === FINGERS, 'a hand has five fingers');
    assert(Number.isFinite(share), 'a mix needs a share');

    return from.map((curl, finger) => {
        const other = at(to, finger);

        return [
            mix(curl[0], other[0], share),
            mix(curl[1], other[1], share),
            mix(curl[2], other[2], share),
            mix(curl[3], other[3], share),
        ];
    });
}

export function pick_grip(grips: readonly Grip[], tilt: number): Grip {
    assert(grips.length > 1, 'there is only one way to hold it');
    assert(Number.isFinite(tilt), 'a grip is tilted by an angle');

    const next = grips.findIndex((grip) => grip.tilt <= tilt);
    const last = next < 0 ? grips.length - 1 : Math.max(1, next);
    const [from, to] = [at(grips, last - 1), at(grips, last)];
    assert(from.tilt > to.tilt, 'the grips are sorted from level to steep');

    const share = clamp((from.tilt - tilt) / (from.tilt - to.tilt), 0, 1);

    return {
        back: mix(from.back, to.back, share),
        curls: mix_curls(from.curls, to.curls, share),
        depth: mix(from.depth, to.depth, share),
        spread: mix(from.spread, to.spread, share),
        thumb: [
            mix(from.thumb[0], to.thumb[0], share),
            mix(from.thumb[1], to.thumb[1], share),
        ],
        tilt: mix(from.tilt, to.tilt, share),
    };
}

export function swing_hand(
    from: Vector,
    to: Vector,
    share: number,
    { out, shoulder }: Swing,
): Vector {
    assert(is_vector(from, to), 'a hand swings from one place to another');
    assert(share >= 0, 'a share is never negative');
    assert(share <= 1, 'a share is never more than one');
    assert(is_vector(out, shoulder), 'a hand swings around a shoulder');

    const [first, last] = [subtract(from, shoulder), subtract(to, shoulder)];
    const [start, end] = [normalize(first), normalize(last)];
    const apart = 1 - dot(start, end);
    const aside = scale(out, 2 * apart * share * (1 - share));
    const way = normalize(add(mix_vector(start, end, share), aside));

    return add(shoulder, scale(way, mix(length(first), length(last), share)));
}

function read_angle(from: Vector, to: Vector, axis: Vector): number {
    assert(is_vector(from, to), 'an angle lies between two directions');
    assert(length(axis) > 0, 'an angle turns about an axis');

    const start = subtract(from, scale(axis, dot(from, axis)));
    const end = subtract(to, scale(axis, dot(to, axis)));
    const angle = Math.atan2(dot(cross(start, end), axis), dot(start, end)) * 180 / Math.PI;
    assert(Number.isFinite(angle), 'the angle is out of range');

    return angle;
}

function read_pitch(tip: Vector, { deep, hinge, palm }: Dip): number {
    assert(is_vector(tip), 'a finger ends somewhere');
    assert(Number.isFinite(deep), 'a finger reaches down by a distance');
    assert(length(hinge) > 0, 'a finger bends about a hinge');
    assert(length(palm) > 0, 'a palm faces somewhere');

    const axis = normalize(hinge);
    const along = scale(axis, dot(axis, tip));
    const [ahead, aside] = [dot(subtract(tip, along), palm), dot(cross(axis, tip), palm)];
    const share = clamp((deep - dot(along, palm)) / Math.hypot(ahead, aside), -1, 1);
    const pitch = (Math.atan2(aside, ahead) - Math.acos(share)) * 180 / Math.PI;

    return clamp(pitch, PITCH_LEAST, PITCH_MOST);
}

function read_slot(side: Side, finger: number): number {
    assert(side.length > 0, 'a hand is left or right');
    assert(finger < FINGERS, 'a hand has five fingers');

    return finger + (side === 'Left' ? 0 : FINGERS);
}
