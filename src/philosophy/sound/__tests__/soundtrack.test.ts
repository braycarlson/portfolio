import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { project } from '@/philosophy/engine/camera';
import { at } from '@/philosophy/engine/vector';
import { SOUNDS, type SoundName } from '../catalog';
import { Soundtrack } from '../soundtrack';
import { find_note } from '../tuning';
import { FakeContext, fill_library, HEARD_NOTHING, next_of, type FakeNode } from './audio';
import type { Cue, CueKind } from '@/philosophy/engine/cues';
import type { Heard } from '@/philosophy/engine/stage';

const FRAME = 1 / 60;

interface Played {
    readonly gain: number;
    readonly index: number;
    readonly name: SoundName;
    readonly rate: number;
    readonly started: number;
}

class Stand {
    private known = 0;

    public readonly context = new FakeContext();
    public readonly soundtrack: Soundtrack;

    constructor() {
        const context = this.context as unknown as AudioContext;
        this.soundtrack = new Soundtrack(context, fill_library(), 0);
        this.soundtrack.turn({ chord: 'wide', tune: 0 }, 0);
        this.known = this.context.find('source').length;
        assert(this.known > 0, 'the soundtrack has no sources');
    }

    public hear(heard: Partial<Heard>, time: number): readonly Played[] {
        assert((heard.pace ?? 1) > 0, 'the pace is not positive');
        assert(time >= 0, 'the time is negative');

        this.soundtrack.hear({ ...HEARD_NOTHING, ...heard }, time);
        const sources = this.context.find('source').slice(this.known);
        this.known += sources.length;

        return sources.map(describe_played);
    }
}

function create_cue(kind: CueKind, detail: Partial<Cue> = {}): Cue {
    assert(kind.length > 0, 'the sound kind is empty');
    assert(detail.kind === undefined, 'the cue detail contains a duplicate kind');

    return { force: 1, kind, late: 0, spot: [0, 0, 0], stone: null, worn: 0, ...detail };
}

function describe_played(source: FakeNode): Played {
    assert(source.started !== null, 'the source has not started');

    const value = source.buffer?.getChannelData(0)[0] ?? 0;
    const { index, name } = at(SOUNDS, value - 1);

    return {
        gain: next_of(source).gain.value,
        index,
        name,
        rate: source.playbackRate.value,
        started: source.started,
    };
}

function find_named(played: readonly Played[], wanted: SoundName): Played {
    assert(played.length > 0, 'the list of played sounds is empty');
    assert(wanted.length > 0, 'the sound name is empty');

    return at(played.filter(({ name }) => name === wanted), 0);
}

describe('Soundtrack', () => {
    test('plays the note of the stone with a fixed delay after the hit', () => {
        const stand = new Stand();

        for (const [stone, late] of [[2, 0], [3, 0.004], [4, 0.012]] as const) {
            const cues = [create_cue('stone', { late, stone })];
            const { index, started } = find_named(stand.hear({ cues }, 1 + stone), 'note');

            expect(index).toBe(find_note(stone, 9, 0));
            expect(started + late).toBeCloseTo(1 + stone + 0.02, 9);
        }
    });

    test('plays repeated hits of a stone more quietly until a long pause', () => {
        const stand = new Stand();

        const [first, second, third, other, later] = [
            [5, 1],
            [5, 1.5],
            [5, 2],
            [6, 2.5],
            [5, 300],
        ].map(([stone = 0, time = 0]) => {
            const cues = [create_cue('stone', { stone })];

            return find_named(stand.hear({ cues }, time), 'note').gain;
        }) as [number, number, number, number, number];

        expect(second).toBeLessThan(0.95 * first);
        expect(third).toBeLessThan(second);
        expect(other / first).toBeGreaterThan(0.75);
        expect(later / first).toBeGreaterThan(0.75);
    });

    test('does not play the same recording twice in a row', () => {
        const stand = new Stand();
        const cues = [create_cue('drop')];

        const drops = Array.from({ length: 60 }, (_, count) => {
            return find_named(stand.hear({ cues }, 1 + count), 'drop');
        });

        const repeats = drops.slice(1).filter(({ index }, place) => {
            return index === at(drops, place).index;
        });

        expect(repeats).toEqual([]);
        expect(new Set(drops.map(({ index }) => index)).size).toBe(8);
        expect(new Set(drops.map(({ rate }) => rate)).size).toBeGreaterThan(50);
    });

    test('pans a sound to its position in the picture', () => {
        const stand = new Stand();

        for (const spot of [[-6, 0, 0], [0, 0, 0], [6, 0, 0]] as const) {
            const before = stand.context.find('panner').length;
            stand.hear({ cues: [create_cue('drop', { spot })] }, 1);
            const { pan } = at(stand.context.find('panner'), before);
            const [seen] = project(HEARD_NOTHING.look, spot);

            expect(Math.sign(pan.value)).toBe(Math.sign(seen));
            expect(Math.abs(pan.value)).toBeLessThanOrEqual(Math.abs(seen));
        }
    });

    test('a slow pace lowers the pitch of sounds but not of notes', () => {
        const [plain, slow] = [1, 0.3].map((pace) => {
            const cues = [create_cue('stone', { stone: 4 }), create_cue('plunge')];

            return new Stand().hear({ cues, pace }, 1);
        }) as [readonly Played[], readonly Played[]];

        const [note, note_slow] = [plain, slow].map((played) => find_named(played, 'note').rate);
        const [fall, fall_slow] = [plain, slow].map((played) => find_named(played, 'plunge').rate);

        expect(note_slow).toBe(Number(note));
        expect(fall_slow).toBeLessThan(0.8 * Number(fall));
    });

    test('reduces the chord level without cues and restores it at the next cue', () => {
        const stand = new Stand();
        const chord = next_of(at(stand.context.find('filter'), 0));
        stand.hear({}, 0.1);
        const full = chord.gain.value;

        for (let time = 0.2; time < 60; time += FRAME) stand.hear({}, time);

        const sunk = chord.gain.value;
        stand.hear({ cues: [create_cue('stone', { stone: 1 })] }, 60);

        expect(sunk).toBeLessThan(0.4 * full);
        expect(sunk).toBeGreaterThan(0.2 * full);
        expect(chord.gain.value).toBeCloseTo(full, 9);
    });

    test('the chord is silent when the lamp is off', () => {
        const stand = new Stand();
        const chord = next_of(at(stand.context.find('filter'), 0));
        stand.hear({ lamp: 0 }, 1);

        expect(chord.gain.value).toBe(0);
    });

    test('crossfades to the next chord', () => {
        const stand = new Stand();
        const before = stand.context.find('source').filter(({ started }) => started === 0);
        stand.soundtrack.turn({ chord: 'home', tune: 0 }, 5);
        const after = stand.context.find('source').filter(({ started }) => started === 5);
        const ended = before.filter(({ stopped }) => stopped !== null);

        expect(after.length).toBe(10);
        expect(ended.length).toBe(10);
        expect(ended.every(({ stopped }) => Number(stopped) > 8)).toBe(true);
    });

    test('does not create nodes when the chord is the same', () => {
        const stand = new Stand();
        const before = stand.context.nodes.length;
        stand.soundtrack.turn({ chord: 'wide', tune: 0 }, 5);

        expect(stand.context.nodes.length).toBe(before);
    });

    test('connects a tap to the touch output of the mixer', () => {
        const stand = new Stand();
        const before = stand.context.find('source').length;
        stand.soundtrack.tap(2);
        const tap = at(stand.context.find('source'), before);
        const { outs } = next_of(next_of(tap));

        expect(describe_played(tap).name).toBe('tap');
        expect(outs).toContain(stand.soundtrack.mixer.touch as unknown as FakeNode);
    });
});
