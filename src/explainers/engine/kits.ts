import { assert } from '@/utils/assert';
import cube_hit from './shaders/cube.hit.glsl?raw';
import cube_light from './shaders/cube.light.glsl?raw';
import walls_cube_lamp from './shaders/walls.cube.lamp.glsl?raw';
import walls_cube_props from './shaders/walls.cube.props.glsl?raw';
import walls_hit from './shaders/walls.hit.glsl?raw';
import walls_lamp from './shaders/walls.lamp.glsl?raw';
import walls_light from './shaders/walls.light.glsl?raw';
import walls_props from './shaders/walls.props.glsl?raw';
import type { Kit } from './kit';

export function create_walls_kit(wall_total: number): Kit {
    assert(wall_total > 0, 'a kit with walls has at least one');

    return Object.freeze({
        constants: { wall_total },
        light: [walls_light, walls_lamp].join('\n'),
        props: [walls_hit, walls_props].join('\n'),
    });
}

export function create_walls_cube_kit(wall_total: number): Kit {
    assert(wall_total > 0, 'a kit with walls has at least one');

    return Object.freeze({
        constants: { wall_total },
        light: [walls_light, cube_light, walls_cube_lamp].join('\n'),
        props: [walls_hit, cube_hit, walls_cube_props].join('\n'),
    });
}
