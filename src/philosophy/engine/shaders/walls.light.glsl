uniform vec4 u_wall_places[wall_total];
uniform vec4 u_wall_sizes[wall_total];

vec3 to_wall(vec3 spot, int index) {
    return u_wall_places[index].w > 0.5 ? spot.zyx : spot;
}

float through_face(vec3 start, vec3 end, float face, vec4 size, float source) {
    float share = (face - start.x) / (end.x - start.x);

    if (share <= 0.0 || share >= 1.0) return 1.0;

    vec2 spot = mix(start.yz, end.yz, share);
    float soft = max(source * share, 0.006);
    vec2 beyond = abs(spot) - size.yx;
    float open = size.w > 0.0 ? 1.0 - smoothstep(size.w - soft, size.w + soft, length(spot)) : 0.0;

    return max(open, smoothstep(-soft, soft, max(beyond.x, beyond.y)));
}

float key_through_face(vec3 start, float face, vec4 size, mat3 light) {
    float reach = (face - start.x) / light[2].x;

    if (reach <= 0.0) return 1.0;

    vec2 spot = start.yz + light[2].yz * reach;
    vec2 wide = key_half.x * abs(light[0].yz - light[2].yz * light[0].x / light[2].x) * reach;
    wide += key_half.y * abs(light[1].yz - light[2].yz * light[1].x / light[2].x) * reach;
    wide = max(wide, 0.004);
    vec2 shared = max(min(spot + wide, size.yx) - max(spot - wide, -size.yx), 0.0) / (2.0 * wide);
    float soft = 0.5 * (wide.x + wide.y);
    float open = size.w > 0.0 ? 1.0 - smoothstep(size.w - soft, size.w + soft, length(spot)) : 0.0;

    return 1.0 - shared.x * shared.y * (1.0 - open);
}

float key_past_walls(vec3 spot) {
    float open = 1.0;

    for (int index = u_first; index < wall_total; index += 1) {
        vec4 place = u_wall_places[index];
        vec4 size = u_wall_sizes[index];

        if (place.z < 2.0 * size.y) {
            vec3 start = to_wall(spot - vec3(place.x, size.y - place.z, place.y), index);

            mat3 light = mat3(
                to_wall(key_side, index),
                to_wall(key_rise, index),
                to_wall(key_ray, index)
            );

            open *= min(
                key_through_face(start, -size.z, size, light),
                key_through_face(start, size.z, size, light)
            );
        }
    }

    return open;
}

float through_walls(vec3 from, vec3 to, float source) {
    float open = 1.0;

    for (int index = u_first; index < wall_total; index += 1) {
        vec4 place = u_wall_places[index];
        vec4 size = u_wall_sizes[index];

        if (place.z < 2.0 * size.y) {
            vec3 middle = vec3(place.x, size.y - place.z, place.y);
            vec3 start = to_wall(from - middle, index);
            vec3 end = to_wall(to - middle, index);

            open *= min(
                through_face(start, end, -size.z, size, source),
                through_face(start, end, size.z, size, source)
            );
        }
    }

    return open;
}
