import { assert } from '@/assert';
import { find_story_after, STORIES, type Story } from './stories';

export interface Entry {
    readonly href: string;
    readonly index: number;
    readonly name: string;
}

export interface Group {
    readonly entries: readonly Entry[];
    readonly name: string;
}

export interface Next {
    readonly href: string;
    readonly kind: 'Next' | 'Next story';
    readonly name: string;
}

export interface Outline {
    readonly groups: readonly Group[];
    readonly opening: Entry;
    readonly others: readonly Story[];
    readonly story: Story;
}

export interface Part {
    readonly id: string;
    readonly name: string;
}

export interface Scene {
    readonly id: string;
    readonly name: string;
    readonly part: string | null;
}

export function find_next(scenes: readonly Scene[], index: number, story: Story): Next {
    assert(index >= 0, 'the scene index is negative');
    assert(index < scenes.length, 'the scene index is out of range');
    assert(STORIES.includes(story), 'the story does not exist');

    const scene = scenes[index + 1];

    if (scene) return { href: `#${scene.id}`, kind: 'Next', name: scene.name };

    const { href, name } = find_story_after(story);

    return { href, kind: 'Next story', name };
}

export function is_lit(next: Next, step: number, steps_total: number): boolean {
    assert(next.name.length > 0, 'the name of the next scene is empty');
    assert(step >= 0, 'the step index is negative');
    assert(step < steps_total, 'the step index is out of range');

    if (steps_total === 1) return true;

    return next.kind === 'Next story' && step === steps_total - 1;
}

function name_part(part: string | null, parts: readonly Part[]): string {
    assert(part !== '', 'the part id is empty');
    assert(Array.isArray(parts), 'the parts are not an array');

    if (part === null) return '';

    const found = parts.find(({ id }) => id === part);
    assert(found !== undefined, `the part ${part} does not exist`);

    return found.name;
}

export function outline(
    scenes: readonly Scene[],
    parts: readonly Part[],
    story: Story,
): Outline {
    assert(parts.every(({ id }) => id.length > 0), 'a part id is empty');
    assert(scenes.length > 0, 'the story has no scenes');
    assert(STORIES.includes(story), 'the story does not exist');

    const [opening, ...entries] = scenes.map(({ id, name, part }, index) => {
        return { href: `#${id}`, index, name, part };
    });

    assert(opening !== undefined, 'the opening scene is missing');

    const starts = entries.filter(({ part }, place) => {
        return place === 0 || entries[place - 1]?.part !== part;
    });

    const groups = starts.map(({ index, part }, place) => {
        const end = starts[place + 1]?.index ?? scenes.length;

        return {
            entries: entries.filter((entry) => entry.index >= index && entry.index < end),
            name: name_part(part, parts),
        };
    });

    return { groups, opening, others: STORIES.filter((other) => other !== story), story };
}
