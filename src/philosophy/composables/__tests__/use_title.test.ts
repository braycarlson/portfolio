import { afterEach, describe, expect, test, vi } from 'bun:test';
import { effectScope, nextTick, shallowRef } from 'vue';
import { STORIES } from '../../stories';
import { use_title } from '../use_title';

afterEach(() => { vi.unstubAllGlobals(); });

describe('the title of the tab', () => {
    test.each(STORIES.map((story) => [story.name, story] as const))(
        'names the scene and the story, and on the opening only the story: %s',
        async (_, story) => {
            const tab = { title: '' };
            vi.stubGlobal('document', tab);

            const scene = shallowRef({ name: story.name });
            const scope = effectScope();
            scope.run(() => { use_title(scene, story); });
            expect(tab.title).toBe(story.name);

            scene.value = { name: 'Assertions' };
            await nextTick();
            expect(tab.title).toBe(`Assertions, ${story.name}`);

            scene.value = { name: story.name };
            await nextTick();
            expect(tab.title).toBe(story.name);
            scope.stop();
        },
    );
});
