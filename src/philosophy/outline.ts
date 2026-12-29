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
    assert(index >= 0, 'the scenes are counted from zero');
    assert(index < scenes.length, 'there is no such scene');
    assert(STORIES.includes(story), 'there is no such story');

    const scene = scenes[index + 1];

    if (scene) return { href: `#${scene.id}`, kind: 'Next', name: scene.name };

    const { href, name } = find_story_after(story);

    return { href, kind: 'Next story', name };
}

export function is_lit(next: Next, step: number, steps_total: number): boolean {
    assert(next.name.length > 0, 'the way on leads to something');
    assert(step >= 0, 'the steps are counted from zero');
    assert(step < steps_total, 'there is no such step');

    if (steps_total === 1) return true;

    return next.kind === 'Next story' && step === steps_total - 1;
}

function name_part(part: string | null, parts: readonly Part[]): string {
    assert(part !== '', 'a part has a name or there is none');
    assert(Array.isArray(parts), 'the parts are a list');

    if (part === null) return '';

    const found = parts.find(({ id }) => id === part);
    assert(found !== undefined, `there is no such part: ${part}`);

    return found.name;
}

export function outline(
    scenes: readonly Scene[],
    parts: readonly Part[],
    story: Story,
): Outline {
    assert(parts.every(({ id }) => id.length > 0), 'a part has an id');
    assert(scenes.length > 0, 'a story has scenes');
    assert(STORIES.includes(story), 'there is no such story');

    const [opening, ...entries] = scenes.map(({ id, name, part }, index) => {
        return { href: `#${id}`, index, name, part };
    });

    assert(opening !== undefined, 'a story has an opening');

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
