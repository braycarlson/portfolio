import { assert } from '@/assert';

export const HOME = '/#philosophy';

export interface Story {
    readonly href: string;
    readonly name: string;
}

export const POWER_OF_TEN: Story = Object.freeze({
    href: '/power-of-ten/',
    name: 'The Power of Ten',
});

export const TESTING: Story = Object.freeze({ href: '/testing/', name: 'The Hunt' });
export const TIGERSTYLE: Story = Object.freeze({ href: '/tigerstyle/', name: 'TigerStyle' });
export const STORIES: readonly Story[] = Object.freeze([POWER_OF_TEN, TIGERSTYLE, TESTING]);

export function find_story_after(story: Story): Story {
    assert(STORIES.includes(story), `there is no such story: ${story.name}`);

    const after = STORIES[(STORIES.indexOf(story) + 1) % STORIES.length];
    assert(after !== undefined, 'the last story is followed by the first');

    return after;
}
