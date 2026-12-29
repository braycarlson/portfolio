import { assert } from '@/assert';
import { at, type Pair, type Vector } from '@/philosophy/engine/vector';
import { find_film, SHEETS } from '../../engine/sheets';
import { PITCH } from '../../engine/view';
import { wrap } from '../../engine/wrap';
import { find_things, is_near, pan_to, type Acted, type ActorName, type Seen } from '../seen';
import { strike, type Flow, type Strike, type StrikeName } from '../strikes';

const AFLOAT = 0.5;
const BRIDGE_WIDE = 139;
const FOOT_AHEAD = 20;
const FOOT_FIRM = 0.85;
const LANDS = 25;
const LEAPS = 22;
const LUNGE = 0.6;
const PACE_LOUDER = 400;
const PATH: Pair = Object.freeze([-25, 56] as const);
const PAW_LEAST = 0.3;
const PENCIL: readonly number[] = Object.freeze([6, 7, 8]);
const PURR_ASLEEP = 0.75;
const SLANT = Math.sin(PITCH);
const SLEEPS = 'asleep';
const THROWN = 7;

const BEATS: Readonly<Record<string, readonly number[]>> = Object.freeze({
    carry: [0, 0.5],
    gallop: [0.34, 0.78],
    trot: [0, 0.5],
    walk: [0.19, 0.69],
});

const PURRING: Readonly<Record<string, number>> = Object.freeze({
    nap: PURR_ASLEEP,
    purr: 1,
    rub: 1,
});

type Cat = 'ellie' | 'mamas';

const CATS: readonly Cat[] = Object.freeze(['ellie', 'mamas']);
const JUMPS: readonly boolean[] = Object.freeze(find_jumps());
const LANDINGS: readonly number[] = Object.freeze(find_landings());
const LUNGES: readonly number[] = Object.freeze(find_lunges());
const PURRS: ReadonlyMap<Cat, ReadonlyMap<number, number | null>> = read_purrs();

interface Purr {
    readonly level: number;
    readonly pan: number;
}

export class Purrs {
    private readonly heard = new Map<Cat, Purr>();

    public follow(seen: Seen): Flow {
        assert(seen.acted.size > 0, 'the map of actors is empty');

        for (const cat of CATS) this.listen(seen, cat);

        const [loudest] = [...this.heard.values()].sort((one, other) => other.level - one.level);
        const { level, pan } = loudest ?? { level: 0, pan: 0 };
        assert(level <= 1, 'the level of the purr is greater than 1');

        return { level, name: 'purr', pan };
    }

    private listen(seen: Seen, cat: Cat): void {
        assert(seen.acted.size > 0, 'the map of actors is empty');
        assert(PURRS.has(cat), 'the cat has no purr levels');

        const acted = seen.acted.get(cat);
        const level = acted ? PURRS.get(cat)?.get(acted.frame) : undefined;

        if (level === null) return;

        this.heard.delete(cat);

        if (!acted) return;
        if (level === undefined) return;
        if (!is_near(seen, acted.place[0])) return;

        this.heard.set(cat, { level, pan: pan_to(seen, acted.place[0]) });
    }
}

export function hear_paws(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(after.now.time >= before.now.time, 'the scene time decreases');

    const passed = after.now.time - before.now.time;

    return CATS.flatMap((cat): Strike[] => {
        const [now, old] = [after.acted.get(cat), before.acted.get(cat)];

        if (!now) return [];
        if (!old) return [];
        if (now.film !== old.film) return [];
        if (!is_near(after, now.place[0])) return [];

        const pan = pan_to(after, now.place[0]);

        if (now.film === 'pounce') return hear_leap(now, old, pan);

        const { length } = find_film(cat, now.film).frames;
        const beats = (BEATS[now.film] ?? []).map((share) => Math.floor(share * length));

        if (!beats.some((beat) => is_passed(cat, now, old, beat))) return [];

        const level = Math.min(1, PAW_LEAST + find_pace(cat, now, old, passed) / PACE_LOUDER);

        return [strike(find_paw(after, now.place), pan, level)];
    });
}

export function hear_steps(after: Seen, before: Seen): Strike[] {
    assert(after.now.step === before.now.step, 'the 2 moments belong to different steps');
    assert(LANDINGS.length === 2, 'the walk does not have 2 landings');

    const [now, old] = [after.acted.get('angela'), before.acted.get('angela')];

    if (!now) return [];
    if (!old) return [];

    const pan = pan_to(after, now.place[0]);

    if (now.film === 'write') {
        const writes = PENCIL.includes(now.picture);
        const wrote = old.film === 'write' && PENCIL.includes(old.picture);

        return writes && !wrote ? [strike('write', pan)] : [];
    }

    if (now.film !== old.film) return [];
    if (now.film === 'cheer') return hear_jump(now, old, pan);

    const ground = is_bridged(after, now.place[0]) ? 'step-wood' : 'step';

    if (now.film === 'throw') {
        const lunges = LUNGES.some((lunge) => is_passed('angela', now, old, lunge));
        const throws = is_passed('angela', now, old, THROWN);

        return [
            ...lunges ? [strike(ground, pan, LUNGE)] : [],
            ...throws ? [strike('paper', pan)] : [],
        ];
    }

    if (now.film !== 'walk') return [];
    if (!LANDINGS.some((landing) => is_passed('angela', now, old, landing))) return [];
    return [strike(ground, pan)];
}

export function is_passed(actor: ActorName, now: Acted, old: Acted, mark: number): boolean {
    assert(actor in SHEETS, 'the sprite sheet of the actor does not exist');
    assert(now.film === old.film, 'the films of the 2 moments differ');
    assert(mark >= 0, 'the index of the marked picture is negative');

    const { length } = find_film(actor, now.film).frames;
    assert(mark < length, 'the index of the marked picture is out of range');

    const gone = wrap(now.picture - old.picture, length);

    return gone > 0 && wrap(mark - old.picture - 1, length) < gone;
}

function find_jumps(): boolean[] {
    const { feet = [] } = find_film('angela', 'cheer');
    assert(feet.length > 0, 'the film has no foot data');

    const jumps = feet.map((pair) => pair.every((foot) => at(foot, 2) < AFLOAT));
    assert(jumps.includes(true), 'the film has no picture with both feet in the air');
    assert(jumps.includes(false), 'the film has no picture with a foot on the ground');

    return jumps;
}

function find_landings(): number[] {
    const { feet = [], frames } = find_film('angela', 'walk');
    assert(feet.length > 0, 'the film has no foot data');
    assert(feet.length === frames.length, 'the numbers of foot entries and frames differ');

    const firm = feet.map((pair) => pair.some((foot) => (
        at(foot, 0) > FOOT_AHEAD && at(foot, 2) >= FOOT_FIRM
    )));

    const [left = 0, right = 0] = firm.flatMap((lands, picture) => (
        lands && !firm[(picture + firm.length - 1) % firm.length] ? [picture] : []
    ));

    assert(left < right, 'the left landing is not before the right landing');

    const half = firm.length / 2;
    const even = Math.round((left + right - half) / 2);

    return [even, even + half];
}

function find_lunges(): number[] {
    const { feet = [] } = find_film('angela', 'throw');
    assert(feet.length > THROWN, 'the index of the throw is out of range');

    const firm = feet.map((pair) => pair.every((foot) => at(foot, 2) >= FOOT_FIRM));
    const lunges = firm.flatMap((stands, picture) => (
        stands && firm[picture - 1] === false ? [picture] : []
    ));

    assert(lunges.length > 0, 'the list of lunges is empty');

    return lunges;
}

function find_pace(cat: Cat, now: Acted, old: Acted, passed: number): number {
    assert(now.film === old.film, 'the films of the 2 moments differ');
    assert(passed > 0, 'the elapsed time is not positive');

    const { seconds, stride } = find_film(cat, now.film);
    const lasts = seconds.reduce((sum, one) => sum + one, 0);
    const moved = Math.abs(now.place[0] - old.place[0]) / passed;
    const pace = Math.max(moved, stride / lasts);
    assert(pace > 0, 'the pace of the cat is not positive');

    return pace;
}

function find_paw(seen: Seen, [x, , z]: Vector): StrikeName {
    assert(seen.acted.size > 0, 'the map of actors is empty');
    assert(Number.isFinite(x), 'the x coordinate of the actor is not finite');
    assert(Number.isFinite(z), 'the z coordinate of the actor is not finite');

    if (is_bridged(seen, x)) return 'paw-wood';
    return is_snowy(seen, z) ? 'paw-snow' : 'paw';
}

function hear_jump(now: Acted, old: Acted, pan: number): Strike[] {
    assert(now.film === old.film, 'the films of the 2 moments differ');
    assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');

    const [flies, flew] = [at(JUMPS, now.picture), at(JUMPS, old.picture)];

    if (flies === flew) return [];
    return [strike(flies ? 'jump' : 'touchdown', pan)];
}

function hear_leap(now: Acted, old: Acted, pan: number): Strike[] {
    assert(now.film === old.film, 'the films of the 2 moments differ');
    assert(Math.abs(pan) <= 1, 'the pan is not between -1 and 1');

    if (is_reached(LEAPS, now, old)) return [strike('leap', pan)];
    return is_reached(LANDS, now, old) ? [strike('land', pan)] : [];
}

function is_bridged(seen: Seen, x: number): boolean {
    assert(seen.acted.size > 0, 'the map of actors is empty');
    assert(Number.isFinite(x), 'the x coordinate of the actor is not finite');

    return Math.abs(x) < BRIDGE_WIDE && find_things(seen, 'bridge', 'half-').length > 0;
}

function is_reached(mark: number, now: Acted, old: Acted): boolean {
    assert(mark > 0, 'the index of the marked picture is not positive');
    assert(now.film === old.film, 'the films of the 2 moments differ');

    return old.picture < mark && now.picture >= mark;
}

function is_snowy({ moment: { area, lane } }: Seen, z: number): boolean {
    assert(area.length > 0, 'the area name is empty');
    assert(Number.isFinite(lane), 'the position of the lane is not finite');
    assert(Number.isFinite(z), 'the z coordinate of the actor is not finite');

    const row = z * SLANT - lane;
    const [back, front] = PATH;

    return area === 'mountains' && (row < back || row > front);
}

function read_purrs(): ReadonlyMap<Cat, ReadonlyMap<number, number | null>> {
    assert(CATS.length === 2, 'the number of cats is not 2');
    assert(PURR_ASLEEP < 1, 'the purr level of a sleeping cat is not less than 1');

    return new Map(CATS.map((cat) => {
        const levels = new Map<number, Set<number>>();

        for (const [film, { frames, parts = {} }] of Object.entries(SHEETS[cat].films)) {
            const [from = 0, to = 0] = parts[SLEEPS] ?? [];

            for (const [picture, frame] of frames.entries()) {
                const sleeps = picture >= from && picture < to;
                const level = sleeps ? PURR_ASLEEP : PURRING[film] ?? 0;
                levels.set(frame, (levels.get(frame) ?? new Set()).add(level));
            }
        }

        return [cat, new Map([...levels].flatMap(([frame, found]) => {
            const most = Math.max(...found);

            if (most === 0) return [];
            return [[frame, found.has(0) ? null : most] as const];
        }))];
    }));
}
