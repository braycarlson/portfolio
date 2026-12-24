uniform float u_wall_damps[wall_total];

float wall_damp(int index) {
    return u_wall_damps[index];
}

void hit_wall(vec3 from, vec3 ray, int index, inout Hit hit) {
    vec4 place = u_wall_places[index];
    vec3 size = u_wall_sizes[index].zyx;
    float hole = u_wall_sizes[index].w;

    if (place.z >= 2.0 * size.y) return;

    vec3 start = to_wall(from - vec3(place.x, size.y - place.z, place.y), index);
    vec3 way = to_wall(ray, index);
    float near;
    float far;
    vec3 normal;

    if (!enter_box(start, way, size, near, far, normal) || near > hit.far) return;

    vec3 spot = start + way * max(near, 0.0);
    bool in_hole = length(spot.yz) < hole && (near <= 0.0 || abs(normal.x) > 0.5);

    if (in_hole) {
        float a = dot(way.yz, way.yz);

        if (a < 1.0e-9) return;

        float b = dot(start.yz, way.yz);
        float c = dot(start.yz, start.yz) - hole * hole;
        float reach = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
        spot = start + way * reach;

        if (abs(spot.x) > size.x || reach > hit.far || reach < 0.0) return;

        vec3 inward = vec3(0.0, -spot.yz / hole);
        float lip = 1.0 - smoothstep(0.0, 0.035, size.x - abs(spot.x));
        inward = normalize(inward + vec3(sign(spot.x) * lip * 0.85, 0.0, 0.0));
        hit = Hit(reach, index, wall, spot, 0.0, to_wall(inward, index));
    } else if (near > 0.0) {
        normal = soften_box(normal, spot, size, 0.035);

        if (hole > 0.0 && abs(normal.x) > 0.5) {
            float ring = length(spot.yz) - hole;
            float lip = 1.0 - smoothstep(0.0, 0.035, ring);

            normal = normalize(
                normal - vec3(0.0, spot.yz / max(length(spot.yz), 0.01)) * lip * 0.85
            );
        }

        hit = Hit(near, index, wall, spot, 0.0, to_wall(normal, index));
    } else {
        return;
    }
}

void hit_walls(vec3 from, vec3 ray, uint seen, inout Hit hit) {
    seen &= (1u << uint(wall_total)) - 1u;

    for (int guard = u_first; guard < wall_total; guard += 1) {
        if (seen == 0u) break;

        hit_wall(from, ray, lowest_of(seen), hit);
        seen &= seen - 1u;
    }
}

float crowd_past_walls(vec3 spot) {
    float open = 1.0;

    for (int index = u_first; index < wall_total; index += 1) {
        vec4 place = u_wall_places[index];
        vec4 size = u_wall_sizes[index];
        float up = 1.0 - smoothstep(0.0, 2.0 * size.y, place.z);
        vec3 apart = to_wall(spot - vec3(place.x, 0.0, place.y), index);
        vec2 beside = max(abs(apart.xz) - size.zx, 0.0);
        open *= 1.0 - 0.55 * up * exp(-length(beside) * 1.5);
    }

    return open;
}
