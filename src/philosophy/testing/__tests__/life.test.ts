import { describe, expect, test } from 'bun:test';
import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import type { Sprite } from '../engine/moment';
import { SHEETS } from '../engine/sheets';
import type { Scene } from '../engine/watch';
import { SCENES } from './all';
import { find_figures } from './figures';

const FROZEN_MOST = 2.5;
const PARTY = Object.freeze(['angela', 'ellie', 'mamas'] as const);
const ROWS = Object.freeze(Object.entries(SCENES).map(([id, scene]) => ({ id, scene })));
const SAMPLE = 0.1;
const TOGETHER_MOST = 0.3;
const WATCHED = 26;

type Member = typeof PARTY[number];

function count_samples(scene: Scene, step: number): number {
    assert(step >= 0, 'the step index is negative');
    assert(step < scene.stills.length, 'the step index is out of range');

    return Math.floor(Math.min(scene.lasts[step] ?? WATCHED, WATCHED) / SAMPLE);
}

function find_frozen(scene: Scene, step: number, member: Member): number {
    assert(PARTY.includes(member), 'the name is not one of the 3 characters');
    assert(step < scene.stills.length, 'the step index is out of range');

    const samples = count_samples(scene, step);
    let frozen = 0;
    let last = '';
    let since = 0;

    for (let index = 0; index < samples; index += 1) {
        const { frame, place } = find_member(scene, step, index * SAMPLE, member);
        const shown = [frame, ...place.map((value) => value.toFixed(1))].join(' ');

        if (shown !== last) since = index;

        frozen = Math.max(frozen, (index - since) * SAMPLE);
        last = shown;
    }

    assert(frozen < WATCHED, 'the frozen time is not less than the watched time');

    return frozen;
}

function find_member(scene: Scene, step: number, clock: number, member: Member): Sprite {
    assert(PARTY.includes(member), 'the name is not one of the 3 characters');
    assert(clock >= 0, 'the step time is negative');
    assert(step < scene.stills.length, 'the step index is out of range');

    const now = { aspect: 1.6, before: step, clock, left: 0, step, time: clock };
    const { sprites } = scene.read(now);

    return at(find_figures(sprites, member), 0);
}

function find_together(scene: Scene, step: number): number {
    assert(step >= 0, 'the step index is negative');
    assert(step < scene.stills.length, 'the step index is out of range');

    const ellie = name_pictures('ellie');
    const mamas = name_pictures('mamas');
    const samples = count_samples(scene, step);
    let together = 0;

    for (let index = 0; index < samples; index += 1) {
        const one = find_member(scene, step, index * SAMPLE, 'ellie');
        const other = find_member(scene, step, index * SAMPLE, 'mamas');

        if (ellie.get(one.frame) === mamas.get(other.frame)) together += 1;
    }

    assert(samples > 0, 'the number of samples is not positive');

    return together / samples;
}

function name_pictures(member: Member): ReadonlyMap<number, string> {
    assert(PARTY.includes(member), 'the name is not one of the 3 characters');

    const names = Object.entries(SHEETS[member].films).flatMap(([film, { frames }]) => (
        frames.map((frame, picture): [number, string] => [frame, `${film} ${picture}`])
    ));

    assert(names.length > 0, 'the list of frame names is empty');

    return new Map(names.toReversed());
}

describe('the movement of the characters', () => {
    test.each(ROWS)('no character is still for more than 2.5 seconds: $id', ({ scene }) => {
        for (const step of scene.stills.keys()) {
            for (const member of PARTY) {
                expect(find_frozen(scene, step, member)).toBeLessThanOrEqual(FROZEN_MOST);
            }
        }
    });

    test.each(ROWS)('the cats have different poses most of the time: $id', ({ scene }) => {
        for (const step of scene.stills.keys()) {
            expect(find_together(scene, step)).toBeLessThan(TOGETHER_MOST);
        }
    });
});
