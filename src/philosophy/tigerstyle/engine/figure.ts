import { assert } from '@/assert';
import { clamp, mix, mix_vector } from '@/philosophy/engine/easing';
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
} from '@/philosophy/engine/vector';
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
import { chain, create_affine, read_shift, write_affine } from './affine';
import { Joints, type Joint } from './joints';
import type { Cast } from './cast';

const ACROSS: Vector = Object.freeze([1, 0, 0] as const);
const ARM_GIVE = 0.05;
const FINGERS = 5;
const FOLLOWS = 0.78;
const GRASP_TURNS = 4;
const JOINTS = 3;
const LEG_FIRM = 0.996;
const NECK = Object.freeze(['Neck', 'Neck1', 'Head'] as const);
const PITCH_LEAST = -44;
const PITCH_MOST = 88;
const SIDEWAYS_MOST = Object.freeze([56, 40, 28, 28, 42] as const);
const SPINE = Object.freeze(['LowerBack', 'Spine', 'Spine1'] as const);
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
    readonly slides?: Vector;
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

interface Limbs {
    readonly arm: number;
    readonly elbow: number;
    readonly fingers: readonly number[];
    readonly foot: number;
    readonly hand: number;
    readonly knee: number;
    readonly shoulder: number;
    readonly thigh: number;
    readonly toes: number;
    readonly twist: number;
}

interface Swing {
    readonly out: Vector;
    readonly shoulder: Vector;
}

const SIDES = Object.freeze(['Left', 'Right'] as const);

export class Figure {
    private readonly bones: readonly number[];
    private readonly cast: Cast;
    private readonly frame = create_affine();
    private readonly held = create_affine();
    private readonly index: ReadonlyMap<string, number>;
    private readonly joints: Joints;
    private readonly limbs: Readonly<Record<Side, Limbs>>;
    private readonly neck: readonly number[];
    private readonly rig: Rig;
    private readonly spine: readonly number[];
    private root: Joint = Object.freeze({
        place: Object.freeze([0, 0, 0] as const),
        turned: BASIS_STILL,
    });

    constructor(cast: Cast, prefix = '') {
        assert(cast.layout.bones.length > 0, 'the list of bones is empty');
        assert(typeof prefix === 'string', 'the prefix is not a string');

        const rig = cast.layout.rigs?.find((other) => other.prefix === prefix);
        assert(rig !== undefined, `the cast has no rig with the prefix ${prefix}`);

        this.bones = rig.names.map((name) => cast.find(prefix + name));
        this.cast = cast;
        this.index = new Map(rig.names.map((name, index) => [name, index]));
        this.joints = new Joints(rig.parents, rig.rest);
        this.limbs = { Left: this.find_limbs('Left'), Right: this.find_limbs('Right') };
        this.neck = NECK.map((name) => this.find(name));
        this.rig = rig;
        this.spine = SPINE.map((name) => this.find(name));
    }

    public pose(stance: Stance): void {
        assert(is_vector(stance.place), 'the position of the figure is not a valid vector');

        this.bow(stance);

        for (const side of SIDES) {
            this.reach(side, stance.arms[side]);
            this.stand(side, stance.legs[side]);
        }

        for (let slot = 0; slot < this.joints.count; slot += 1) this.pin(slot);
    }

    public bow({ chest, head, hips, place, shoulders }: Torso): void {
        assert(chest.every((bent) => is_basis(bent)), 'a chest rotation is not a valid basis');
        assert(head.every((bent) => is_basis(bent)), 'a head rotation is not a valid basis');
        assert(is_basis(hips), 'the hip rotation is not a valid basis');
        assert(is_vector(place), 'the position of the figure is not a valid vector');
        assert(is_basis(shoulders.Left), 'the left shoulder rotation is not a valid basis');
        assert(is_basis(shoulders.Right), 'the right shoulder rotation is not a valid basis');

        this.joints.put(this.find('Hips'), { place, turned: hips });

        for (const [index, slot] of this.spine.entries()) {
            this.joints.follow(slot, at(chest, index));
        }

        for (const [index, slot] of this.neck.entries()) {
            this.joints.follow(slot, at(head, index));
        }

        for (const side of SIDES) {
            const { arm, shoulder } = this.limbs[side];
            this.joints.follow(shoulder, shoulders[side]);
            this.joints.follow(arm, BASIS_STILL);
        }
    }

    public drape(skirt: string, swung: Basis): void {
        assert(skirt.length > 0, 'the skirt name is empty');
        assert(is_basis(swung), 'the swing of the skirt is not a valid basis');

        const hips = this.joints.read_joint(this.find('Hips'));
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
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(pole, wrist), 'the pole or the wrist is not a valid vector');

        return this.fold(side, this.where(`${side}Arm`), { pole, wrist }).joint;
    }

    public grasp(side: Side, grips: readonly Grip[], bar: Bar, pole: Vector): Arm {
        assert(side.length > 0, 'the side is empty');
        assert(grips.length > 1, 'the list has fewer than 2 grips');
        assert(is_vector(bar.inward, bar.place, bar.way), 'a vector of the bar is not valid');
        assert(is_vector(pole), 'the pole of the elbow is not a valid vector');

        const from = this.find_shoulder(side);
        const thumb = scale(normalize(bar.way), side === 'Left' ? -1 : 1);
        let held = this.hold(side, at(grips, 0), bar);

        for (let turn = 0; turn < GRASP_TURNS; turn += 1) {
            const wrist = this.find_wrist(side, held);
            const { end, joint } = this.fold(side, from, { pole, wrist });
            const along = normalize(subtract(end, joint));
            const steep = Math.asin(clamp(dot(along, thumb), -1, 1)) * 180 / Math.PI;
            const inward = cross(bar.way, along);
            assert(length(inward) > 0, 'the cross product of the forearm and the bar is zero');

            held = this.hold(side, pick_grip(grips, -steep * FOLLOWS), { ...bar, inward });
        }

        return { ...held, pole };
    }

    public hold(side: Side, grip: Grip, { inward, place, way }: Bar): Held {
        assert(side.length > 0, 'the side is empty');
        assert(grip.curls.length === FINGERS, 'the grip does not have curls for 5 fingers');
        assert(is_vector(inward, place, way), 'a vector of the bar is not valid');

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
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(arm.place), 'the position of the hand is not a valid vector');

        this.reach(side, arm);

        const { arm: upper, elbow, fingers, hand, twist } = this.limbs[side];

        for (const slot of [upper, elbow, twist, hand, ...fingers]) this.pin(slot);
    }

    public near(place: Vector): Vector {
        assert(is_vector(place), 'the position is not a valid vector');

        return rotate(flip(this.root.turned), subtract(place, this.root.place));
    }

    public point(side: Side, pointed: Pointed, finger: number, goal: Vector): Vector {
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(pointed.palm, pointed.way), 'a hand direction is not a valid vector');
        assert(finger > 0, 'the finger index is not positive');
        assert(is_vector(goal), 'the goal of the finger is not a valid vector');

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
        assert(is_vector(place), 'the position of the figure is not a valid vector');
        assert(Number.isFinite(degrees), 'the rotation angle of the figure is not finite');

        this.root = { place, turned: spin([0, 1, 0], degrees) };
        write_affine(this.frame, this.root.turned, place);
    }

    public read_hand(side: Side): number {
        assert(side.length > 0, 'the side is empty');

        const { size } = this.rig.hands[side];
        assert(size > 0, 'the size of the hand is not positive');

        return size;
    }

    public read_highest(place: Vector, legs: Stance['legs']): number {
        assert(is_vector(place), 'the position of the figure is not a valid vector');
        assert(is_vector(legs.Left.ankle, legs.Right.ankle), 'an ankle is not a valid vector');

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
        assert(name.length > 0, 'the joint name is empty');

        return at(this.rig.rest, this.find(name));
    }

    public touch(side: Side, held: Held, { bent, finger, goal, pad, slides }: Touch): Curl {
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(held.palm, held.place, held.way), 'a vector of the hand is not valid');
        assert(bent.every(Number.isFinite), 'a bend angle of the finger is not finite');
        assert(finger < FINGERS, 'the finger index is out of range');
        assert(is_vector(goal), 'the goal of the finger is not a valid vector');
        assert(pad >= 0, 'the thickness of the finger pad is negative');
        assert(!slides || length(slides) > 0, 'the slide direction has zero length');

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
        assert(dot(reach, way) > 0, 'the goal is not in front of the knuckle');

        const deep = dot(reach, palm) - pad;
        const [second, third] = bent;
        const hinge = at(this.rig.hinges, read_slot(side, finger) * JOINTS);
        const straight = this.read_tip(side, finger, [0, second, third, 0]);
        const pitch = read_pitch(straight, { deep, hinge, palm: rotate(flip(opposed), palm) });
        const tip = rotate(opposed, rotate(spin(hinge, pitch), straight));
        const landed = slides ? slide(reach, rotate(flip(turned), slides), tip, palm) : reach;
        const across = read_angle(tip, landed, palm);
        const most = at(SIDEWAYS_MOST, finger);
        const sideways = clamp(across, -most, most) * hand;

        return [pitch, second, third, sideways - read_apart(held, finger)];
    }

    public swing(side: Side, from: Arm, to: Arm, share: number): Arm {
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(from.place, to.place), 'a hand position is not a valid vector');
        assert(share >= 0, 'the share is negative');
        assert(share <= 1, 'the share is greater than 1');

        const shoulder = this.find_shoulder(side);
        const out: Vector = [side === 'Left' ? 0.8 : -0.8, 0, 0.6];

        return {
            ...mix_arms(from, to, share),
            place: swing_hand(from.place, to.place, share, { out, shoulder }),
        };
    }

    public toward(way: Vector): Vector {
        assert(is_vector(way), 'the direction is not a valid vector');

        return rotate(flip(this.root.turned), way);
    }

    public where(name: string): Vector {
        assert(name.length > 0, 'the joint name is empty');

        return read_shift(this.joints.read(this.find(name)));
    }

    private curl(side: Side, { curls, spread, thumb }: Arm): void {
        assert(side.length > 0, 'the side is empty');
        assert(curls.length === FINGERS, 'the hand does not have curls for 5 fingers');
        assert(Number.isFinite(spread), 'the spread angle of the fingers is not finite');
        assert(thumb.length === 2, 'the thumb does not have 2 angles');

        const { palm, way } = this.rig.hands[side];
        const { fingers } = this.limbs[side];
        const hand = side === 'Left' ? 1 : -1;
        const opposed = spin(way, thumb[0] * hand);

        for (let finger = 0; finger < FINGERS; finger += 1) {
            const sideways = at(at(curls, finger), JOINTS);
            const apart = read_apart({ spread, thumb }, finger);
            const fanned = spin(palm, (apart + sideways) * hand);
            const fan = finger === 0 ? turn(fanned, opposed) : fanned;

            for (let joint = 0; joint < JOINTS; joint += 1) {
                const hinge = at(this.rig.hinges, read_slot(side, finger) * JOINTS + joint);
                const bent = spin(hinge, at(at(curls, finger), joint));
                const slot = at(fingers, finger * JOINTS + joint);
                this.joints.follow(slot, joint === 0 ? turn(fan, bent) : bent);
            }
        }
    }

    private find(name: string): number {
        assert(name.length > 0, 'the joint name is empty');

        const slot = this.index.get(name);
        assert(slot !== undefined, `the figure has no joint called ${name}`);

        return slot;
    }

    private find_limbs(side: Side): Limbs {
        assert(side.length > 0, 'the side is empty');

        const fingers = Array.from({ length: FINGERS * JOINTS }, (_, index) => (
            this.find(`${side}Finger${Math.floor(index / JOINTS) + 1}${index % JOINTS + 1}`)
        ));

        return {
            arm: this.find(`${side}Arm`),
            elbow: this.find(`${side}ForeArm`),
            fingers,
            foot: this.find(`${side}Foot`),
            hand: this.find(`${side}Hand`),
            knee: this.find(`${side}Leg`),
            shoulder: this.find(`${side}Shoulder`),
            thigh: this.find(`${side}UpLeg`),
            toes: this.find(`${side}ToeBase`),
            twist: this.find(`${side}Twist`),
        };
    }

    private find_shoulder(side: Side): Vector {
        assert(side.length > 0, 'the side is empty');

        const { arm } = this.limbs[side];

        return this.joints.has(arm) ? read_shift(this.joints.read(arm)) : at(this.rig.rest, arm);
    }

    private find_wrist(side: Side, { place, way }: Held): Vector {
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(place, way), 'the hand position or direction is not a valid vector');

        return subtract(place, scale(way, this.rig.hands[side].size));
    }

    private fold(side: Side, from: Vector, { pole, wrist }: Bent): Fold {
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(from, pole, wrist), 'the shoulder, pole or wrist is not a valid vector');

        const { arm, elbow, hand } = this.limbs[side];
        const middle = at(this.rig.rest, elbow);
        const upper = subtract(middle, at(this.rig.rest, arm));
        const lower = subtract(at(this.rig.rest, hand), middle);
        const limb = { give: ARM_GIVE, lower: length(lower), pole, upper: length(upper) };

        return { ...bend(from, wrist, limb), from, lower, upper };
    }

    private pin(slot: number): void {
        assert(slot < this.joints.count, 'the joint index is out of range');

        chain(this.held, this.frame, this.joints.read(slot));
        this.cast.hang(at(this.bones, slot), this.held, at(this.rig.rest, slot));
    }

    private reach(side: Side, arm: Arm): void {
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(arm.palm, arm.place, arm.pole, arm.way), 'an arm vector is not valid');

        const { palm, way } = this.rig.hands[side];
        const { joints } = this;
        const { arm: shoulder, elbow, hand, twist } = this.limbs[side];
        joints.follow(shoulder, BASIS_STILL);

        const wrist = this.find_wrist(side, arm);
        const start = read_shift(joints.read(shoulder));
        const fold = this.fold(side, start, { pole: arm.pole, wrist });
        const { end, from, joint, lower, upper } = fold;
        const first = cross(upper, lower);
        const hinge = cross(subtract(joint, from), subtract(end, joint));
        const high = turn(aim(subtract(joint, from), hinge), flip(aim(upper, first)));
        const low = turn(aim(subtract(end, joint), hinge), flip(aim(lower, first)));
        const held = turn(aim(arm.way, arm.palm), flip(aim(way, palm)));
        const along = rotate(held, lower);
        const rolled = turn(align(along, subtract(end, joint)), held);
        joints.put(shoulder, { place: from, turned: high });
        joints.put(elbow, { place: joint, turned: low });
        joints.put(twist, { place: joint, turned: blend(low, rolled, TWIST_SHARE) });
        joints.put(hand, { place: end, turned: held });
        this.curl(side, arm);
    }

    private read_tip(side: Side, finger: number, curl: Curl): Vector {
        assert(side.length > 0, 'the side is empty');
        assert(finger < FINGERS, 'the finger index is out of range');
        assert(curl.every(Number.isFinite), 'a curl angle of the finger is not finite');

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
        assert(side.length > 0, 'the side is empty');
        assert(is_vector(ankle, pole), 'the ankle or the pole is not a valid vector');
        assert(Number.isFinite(toes), 'the pitch angle of the foot is not finite');
        assert(Number.isFinite(yaw), 'the yaw angle of the foot is not finite');

        const { joints } = this;
        const { rest } = this.rig;
        const { foot, knee, thigh, toes: ball } = this.limbs[side];
        joints.follow(thigh, BASIS_STILL);

        const from = read_shift(joints.read(thigh));
        const upper = subtract(at(rest, knee), at(rest, thigh));
        const lower = subtract(at(rest, foot), at(rest, knee));
        const limb = { give: 0, lower: length(lower), pole, upper: length(upper) };
        const { end, joint } = bend(from, ankle, limb);
        const across = cross([0, 1, 0], pole);
        const high = turn(aim(subtract(joint, from), across), flip(aim(upper, [1, 0, 0])));
        const low = turn(aim(subtract(end, joint), across), flip(aim(lower, [1, 0, 0])));
        const lean = side === 'Left' ? -12 : 12;
        const pointed = turn(spin([0, 1, 0], yaw), spin([1, 0, 0], -toes));
        const flat = turn(pointed, spin([0, 1, 0], lean));
        joints.put(thigh, { place: from, turned: high });
        joints.put(knee, { place: joint, turned: low });
        joints.put(foot, { place: end, turned: flat });
        joints.follow(ball, BASIS_STILL);
    }
}

export function mix_arms(from: Arm, to: Arm, share: number): Arm {
    assert(is_vector(from.place, to.place), 'a hand position is not a valid vector');
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');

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
    assert(from.length === to.length, 'the numbers of curls differ');
    assert(from.length === FINGERS, 'the hand does not have curls for 5 fingers');
    assert(Number.isFinite(share), 'the share is not finite');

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
    assert(grips.length > 1, 'the list has fewer than 2 grips');
    assert(Number.isFinite(tilt), 'the tilt angle is not finite');

    const next = grips.findIndex((grip) => grip.tilt <= tilt);
    const last = next < 0 ? grips.length - 1 : Math.max(1, next);
    const [from, to] = [at(grips, last - 1), at(grips, last)];
    assert(from.tilt > to.tilt, 'the grips are not sorted by descending tilt');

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
    assert(is_vector(from, to), 'a hand position is not a valid vector');
    assert(share >= 0, 'the share is negative');
    assert(share <= 1, 'the share is greater than 1');
    assert(is_vector(out, shoulder), 'the shoulder or outward direction is not a valid vector');

    const [first, last] = [subtract(from, shoulder), subtract(to, shoulder)];
    const [start, end] = [normalize(first), normalize(last)];
    const apart = 1 - dot(start, end);
    const aside = scale(out, 2 * apart * share * (1 - share));
    const way = normalize(add(mix_vector(start, end, share), aside));

    return add(shoulder, scale(way, mix(length(first), length(last), share)));
}

function read_angle(from: Vector, to: Vector, axis: Vector): number {
    assert(is_vector(from, to), 'a direction is not a valid vector');
    assert(length(axis) > 0, 'the rotation axis has zero length');

    const start = subtract(from, scale(axis, dot(from, axis)));
    const end = subtract(to, scale(axis, dot(to, axis)));
    const angle = Math.atan2(dot(cross(start, end), axis), dot(start, end)) * 180 / Math.PI;
    assert(Number.isFinite(angle), 'the angle is not finite');

    return angle;
}

function read_apart({ spread, thumb }: Pick<Held, 'spread' | 'thumb'>, finger: number): number {
    assert(Number.isFinite(spread), 'the spread angle of the fingers is not finite');
    assert(thumb.length === 2, 'the thumb does not have 2 angles');
    assert(finger < FINGERS, 'the finger index is out of range');

    return finger === 0 ? thumb[1] : (finger - 2) * spread;
}

function read_pitch(tip: Vector, { deep, hinge, palm }: Dip): number {
    assert(is_vector(tip), 'the position of the fingertip is not a valid vector');
    assert(Number.isFinite(deep), 'the depth of the goal is not finite');
    assert(length(hinge) > 0, 'the hinge axis has zero length');
    assert(length(palm) > 0, 'the palm direction has zero length');

    const axis = normalize(hinge);
    const along = scale(axis, dot(axis, tip));
    const [ahead, aside] = [dot(subtract(tip, along), palm), dot(cross(axis, tip), palm)];
    const share = clamp((deep - dot(along, palm)) / Math.hypot(ahead, aside), -1, 1);
    const pitch = (Math.atan2(aside, ahead) - Math.acos(share)) * 180 / Math.PI;

    return clamp(pitch, PITCH_LEAST, PITCH_MOST);
}

function read_slot(side: Side, finger: number): number {
    assert(side.length > 0, 'the side is empty');
    assert(finger < FINGERS, 'the finger index is out of range');

    return finger + (side === 'Left' ? 0 : FINGERS);
}

function slide(goal: Vector, along: Vector, tip: Vector, palm: Vector): Vector {
    assert(is_vector(goal, tip), 'the goal or the fingertip is not a valid vector');
    assert(length(along) > 0, 'the slide direction has zero length');
    assert(length(palm) > 0, 'the palm direction has zero length');

    const [from, way, end] = [goal, along, tip].map((place) => (
        subtract(place, scale(palm, dot(place, palm)))
    )) as [Vector, Vector, Vector];
    const long = dot(way, way);
    const near = subtract(from, scale(way, dot(from, way) / long));
    const left = Math.max(0, dot(end, end) - dot(near, near));

    return add(near, scale(way, Math.sqrt(left / long)));
}
