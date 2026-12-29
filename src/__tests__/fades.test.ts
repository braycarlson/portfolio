import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assert } from '@/assert';
import { QUERY_HANDHELD } from '@/philosophy/engine/renderer';

const CHANGES_MOST = 20;
const FADES_LEAST = 15;
const HOME = join(import.meta.dir, '../philosophy');
const LENGTHS = Object.freeze(['long', 'medium', 'short']);
const SHARED = join(HOME, 'styles/fades.css');
const SHEETS = Object.freeze(['.css', '.vue']);

const FILES = Object.freeze(
    readdirSync(HOME, { recursive: true }).map(String).filter(is_sheet).sort(),
);

const FADES = Object.freeze(FILES.flatMap(read_fades));

const STEPS: Readonly<Record<string, number>> = Object.freeze(
    Object.fromEntries(LENGTHS.map((length) => [length, count_steps(length)])),
);

function count_steps(length: string): number {
    assert(LENGTHS.includes(length), 'the fade length is unknown');

    const [, rest = ''] = readFileSync(SHARED, 'utf8').split(`--steps-${length}: steps(`);
    const count = Number.parseInt(rest, 10);
    assert(count > 0, `a ${length} fade has no steps`);

    return count;
}

function find_length(fade: string): string {
    assert(fade.length > 0, 'the fade is empty');

    return LENGTHS.find((length) => fade.includes(`var(--steps-${length}, `)) ?? '';
}

function find_seconds(fade: string): number {
    assert(fade.length > 0, 'the fade is empty');

    const word = fade.split(' ').find((part) => Number.parseFloat(part) > 0) ?? '';
    assert(word.endsWith('s'), `the fade has no duration: ${fade}`);

    return Number.parseFloat(word);
}

function is_sheet(name: string): boolean {
    assert(name.length > 0, 'the file name is empty');

    return SHEETS.some((ending) => name.endsWith(ending));
}

function read_fades(name: string): readonly (readonly [string, string])[] {
    assert(is_sheet(name), 'the file is not a style sheet');

    const text = readFileSync(join(HOME, name), 'utf8');
    const styles = name.endsWith('.vue') ? text.split('<style').slice(1).join('') : text;
    const lines = styles.split('\n').map((line) => line.trim());

    const animations = lines
        .filter((line) => line.startsWith('animation: '))
        .filter((line) => line !== 'animation: none;')
        .filter((line) => !line.includes(' steps('));

    const transitions = lines
        .filter((line) => line.startsWith('transition: '))
        .filter((line) => line.includes('opacity '));

    return [...animations, ...transitions].map((line) => [name, line] as const);
}

describe('the fades of text above a picture', () => {
    test('the search finds fades in the style sheets', () => {
        expect(FADES.length).toBeGreaterThanOrEqual(FADES_LEAST);
    });

    test('the shared style sheet has a media query for handheld devices', () => {
        expect(readFileSync(SHARED, 'utf8')).toContain(`@media ${QUERY_HANDHELD} {`);
    });

    test.each(FADES)('uses a shared number of steps: %s, %s', (_, fade) => {
        expect(LENGTHS).toContain(find_length(fade));
    });

    test.each(FADES)('changes at most 20 times per second: %s, %s', (_, fade) => {
        const part = fade.split('opacity ').at(-1) ?? fade;
        const rate = (STEPS[find_length(fade)] ?? Infinity) / find_seconds(part);

        expect(rate).toBeLessThanOrEqual(CHANGES_MOST);
    });
});
