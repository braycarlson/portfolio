import { describe, expect, test } from 'bun:test';
import { at } from '@/explainers/engine/vector';
import { assert } from '@/utils/assert';
import { describe_sound, SOUND_NAMES } from '../catalog';
import { arrange, type Part } from '../score';
import { find_note } from '../tuning';
import type { Cue, CueKind } from '@/explainers/engine/cues';

const FORCES = Object.freeze([0.02, 0.2, 0.5, 1, 1.6, 2.4, 4]);
const ROW = Object.freeze({ total: 9, tune: 1 });

const KINDS = Object.freeze(Object.keys({
    ball: true,
    bowl: true,
    close: true,
    crack: true,
    cube: true,
    deck: true,
    drop: true,
    jam: true,
    mirror: true,
    plunge: true,
    rise: true,
    shard: true,
    shatter: true,
    snap: true,
    spurt: true,
    stir: true,
    stone: true,
} satisfies Readonly<Record<CueKind, true>>) as CueKind[]);

function create_cue(kind: CueKind, force: number, worn = 0): Cue {
    assert(kind.length > 0, 'whatever is heard has a kind');
    assert(force > 0, 'whatever is heard has some force');
    assert(worn >= 0, 'a stone can not be better than whole');

    return { force, kind, late: 0, spot: [0, 0, 0], stone: 4, worn };
}

function find_part(parts: readonly Part[], wanted: string): Part {
    assert(parts.length > 0, 'nothing is heard');
    assert(wanted.length > 0, 'a sound has a name');

    return at(parts.filter(({ name }) => name === wanted), 0);
}

describe('the score', () => {
    test.each(KINDS)('knows a sound for a %s, whatever its force', (kind) => {
        for (const force of FORCES) {
            const parts = arrange(create_cue(kind, force), ROW);

            expect(parts.length).toBeGreaterThan(0);

            for (const { gain, index = 0, name, rate = 1 } of parts) {
                expect(SOUND_NAMES).toContain(name);
                expect(index).toBeLessThan(describe_sound(name).total);
                expect(gain).toBeGreaterThan(0);
                expect(gain).toBeLessThan(4.5);
                expect(rate).toBeGreaterThanOrEqual(0.5);
                expect(rate).toBeLessThanOrEqual(1.5);
            }
        }
    });

    test.each(KINDS)('never makes a harder %s softer', (kind) => {
        const levels = FORCES.map((force) => {
            const parts = arrange(create_cue(kind, force), ROW);

            return Math.max(...parts.map(({ gain, name }) => {
                return 20 * Math.log10(gain) + (describe_sound(name).loudness ?? 0);
            }));
        });

        const falls = levels.slice(1).map((level, index) => at(levels, index) - level);

        expect(Math.max(...falls)).toBeLessThan(6);
    });

    test('gives every stone the note of its place in the row', () => {
        const { index } = find_part(arrange(create_cue('stone', 1), ROW), 'note');

        expect(index).toBe(find_note(4, ROW.total, ROW.tune));
    });

    test('lets a worn stone ring less, and a little flat', () => {
        const [whole, worn] = [0, 1].map((share) => {
            return find_part(arrange(create_cue('stone', 1, share), ROW), 'note');
        }) as [Part, Part];

        expect(worn.gain).toBeLessThan(0.4 * whole.gain);
        expect(worn.rate).toBeLessThan(Number(whole.rate));
        expect(worn.rate).toBeGreaterThan(0.95);
    });

    test('lets the water round a stone be heard only after a real landing', () => {
        const [light, hard] = [0.3, 1].map((force) => {
            return arrange(create_cue('stone', force), ROW).map(({ name }) => name);
        });

        expect(light).not.toContain('lap');
        expect(hard).toContain('lap');
    });
});
