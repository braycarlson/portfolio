import { assert } from '@/assert';
import type { Scene } from '../engine/watch';

const LOADERS = import.meta.glob<Scene>('./*.ts', { import: 'SCENE' });

export async function load_scene(name: string): Promise<Scene> {
    assert(name.length > 0, 'the scene name is empty');

    const load = LOADERS[`./${name.split('-').join('_')}.ts`];
    assert(load !== undefined, `the scene ${name} does not exist`);

    const scene = await load();
    assert(scene.stills.length > 0, 'the scene has no steps');

    return scene;
}
