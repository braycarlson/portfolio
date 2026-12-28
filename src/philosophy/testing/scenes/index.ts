import { assert } from '@/assert';
import type { Scene } from '../engine/watch';

const LOADERS = import.meta.glob<Scene>('./*.ts', { import: 'SCENE' });

export async function load_scene(name: string): Promise<Scene> {
    assert(name.length > 0, 'a scene has a name');

    const load = LOADERS[`./${name.split('-').join('_')}.ts`];
    assert(load !== undefined, `there is no scene called ${name}`);

    const scene = await load();
    assert(scene.stills.length > 0, 'a scene has at least one step');

    return scene;
}
