import { watchEffect, type Ref } from 'vue';
import { assert } from '@/assert';
import type { Story } from '../stories';

export function use_title(scene: Readonly<Ref<{ readonly name: string }>>, story: Story): void {
    assert(scene.value.name.length > 0, 'the scene name is empty');
    assert(story.name.length > 0, 'the story name is empty');

    watchEffect(() => {
        const { name } = scene.value;
        document.title = name === story.name ? name : `${name}, ${story.name}`;
    });
}
