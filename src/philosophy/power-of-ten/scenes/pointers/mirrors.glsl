const float dome_deep = 0.40;
const float mirror_outer = mirror_size + mirror_rim;
const float dome_size = (mirror_outer * mirror_outer + dome_deep * dome_deep) / (2.0 * dome_deep);
const float mirror_thick = 0.045;
const float post_size = 0.055;

uniform vec4 u_mirror_stands[mirror_total];

void hit_head(vec3 from, vec3 ray, vec3 facing, inout Hit hit) {
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), facing));
    mat3 axes = mat3(side, cross(facing, side), facing);
    vec3 start = from * axes;
    vec3 way = ray * axes;
    float cap = (mirror_thick - start.z) / way.z;
    vec3 spot = start + way * cap;
    float off = length(spot.xy);

    if (way.z < 0.0 && cap > 0.0 && cap < hit.far && off < mirror_outer) {
        if (off < mirror_size) {
            hit = Hit(cap, 0, mirrored, spot, 1.0, axes * normalize(vec3(-spot.xy * 0.012, 1.0)));
        } else {
            float round = (off - mirror_size) / mirror_rim * 2.0 - 1.0;

            hit = Hit(
                cap,
                0,
                special,
                spot,
                1.0,
                axes * normalize(vec3(spot.xy / off * round, 1.0 - 0.6 * abs(round)))
            );
        }
    }

    float a = dot(way.xy, way.xy);
    float b = dot(start.xy, way.xy);
    float inner = b * b - a * (dot(start.xy, start.xy) - mirror_outer * mirror_outer);

    if (inner > 0.0) {
        float reach = (-b - sqrt(inner)) / a;
        spot = start + way * reach;

        if (reach > 0.0 && reach < hit.far && abs(spot.z) < mirror_thick) {
            hit = Hit(
                reach,
                0,
                special,
                spot,
                1.0,
                axes * normalize(vec3(spot.xy / mirror_outer, spot.z / mirror_thick * 0.7))
            );
        }
    }

    vec3 middle = start - vec3(0.0, 0.0, dome_size - dome_deep - mirror_thick);
    b = dot(middle, way);
    inner = b * b - dot(middle, middle) + dome_size * dome_size;

    if (inner > 0.0) {
        float reach = -b - sqrt(inner);
        spot = start + way * reach;

        if (reach > 0.0 && reach < hit.far && spot.z < -mirror_thick) {
            hit = Hit(reach, 0, special, spot, 0.0, axes * ((middle + way * reach) / dome_size));
        }
    }
}

void hit_post(vec3 from, vec3 ray, inout Hit hit) {
    vec3 start = from - vec3(0.0, glass_center.y - mirror_size - 0.13, 0.0);
    float a = dot(ray.xz, ray.xz);
    float b = dot(start.xz, ray.xz);
    float aside = dot(start.xz, start.xz) - b * b / a;

    if (aside > 0.0256) return;

    if (aside < post_size * post_size) {
        float reach = -b / a - sqrt((post_size * post_size - aside) / a);
        vec3 spot = start + ray * reach;

        if (reach > 0.0 && reach < hit.far && spot.y < 0.0) {
            hit = Hit(reach, 0, special, spot, 1.0, vec3(spot.x, 0.0, spot.z) / post_size);
        }
    }

    vec3 squash = vec3(1.0, 0.8, 1.0);
    start *= squash;
    vec3 way = ray * squash;
    a = dot(way, way);
    b = dot(start, way);
    float inner = b * b - a * (dot(start, start) - 0.0196);

    if (inner > 0.0) {
        float reach = (-b - sqrt(inner)) / a;

        if (reach > 0.0 && reach < hit.far) {
            vec3 spot = start + way * reach;
            hit = Hit(reach, 0, special, spot, 1.0, normalize(spot * squash));
        }
    }
}

void hit_props(vec3 from, vec3 ray, uint seen, inout Hit hit) {
    hit_walls(from, ray, seen, hit);
    seen = (seen >> uint(wall_total)) & ((1u << uint(mirror_total)) - 1u);

    for (int guard = u_first; guard < mirror_total; guard += 1) {
        if (seen == 0u) break;

        int index = lowest_of(seen);
        seen &= seen - 1u;
        vec4 turn = u_mirror_stands[index];
        vec3 start = from - u_mirrors[index].xyz + turned(vec3(0.0, glass_center.y, 0.0), turn);

        if (u_mirrors[index].w < 0.5) continue;
        if (!meets(start - vec3(0.0, 1.62, 0.0), ray, 1.82, hit.far)) continue;

        vec3 own = turned_back(start, turn);
        vec3 way = turned_back(ray, turn);
        vec3 seat = own - vec3(0.0, stone_top - stone_deep, 0.0);
        vec3 size = vec3(stone_half, stone_deep, stone_half);
        Hit found = hit;
        float near;
        float far;
        vec3 normal;

        if (enter_box(seat, way, size, near, far, normal) && near > 0.0 && near < found.far) {
            vec3 spot = seat + way * near;
            found = Hit(near, 20 + index, stone, spot, 0.0, soften_box(normal, spot, size, 0.03));
        }

        hit_post(own, way, found);

        hit_head(
            own - vec3(0.0, glass_center.y, 0.0),
            way,
            turned_back(u_mirror_faces[index].xyz, turn),
            found
        );

        if (found.far < hit.far) {
            hit = Hit(
                found.far,
                found.index,
                found.kind,
                found.local,
                found.look,
                turned(found.normal, turn)
            );
        }
    }
}

float key_past(vec3 spot, int kind) {
    return key_past_walls(spot);
}

float crowd_past(vec3 spot) {
    return crowd_past_walls(spot);
}

void prop_skin(Hit hit, float footprint, inout Skin skin) {
    float off = length(hit.local.xy);
    float brush = swell(vec3(off * 60.0, 3.0, 8.0));
    skin.base = vec3(0.240, 0.226, 0.206);
    skin.sheen = 0.30;
    skin.wet = 1.0;

    if (hit.look < 0.5) {
        vec2 groove = (off - vec2(0.55, 1.12)) / 0.012;
        float ring = exp(-groove.x * groove.x) + exp(-groove.y * groove.y);

        skin.base = vec3(0.078, 0.074, 0.070)
            * mix(0.86, 1.14, brush)
            * (1.0 - 0.5 * min(ring, 1.0));

        skin.sheen = 0.10 * mix(0.8, 1.2, brush);
    }
}

vec2 prop_beams(vec3 from, vec3 ray, float limit, vec3 spot, vec3 normal) {
    vec2 total = vec2(0.0);

    for (int index = u_first; index < u_beam_count; index += 1) {
        float facing = -dot(normal, u_beam_ways[index].xyz);
        float near;
        float far;
        bool crossed = beam_span(from, ray, limit, index, near, far);
        float stride = (far - near) / 3.0 * beam_ahead(ray, index);

        for (int step = u_first; step < 4; step += 1) {
            if (step == 0 ? facing <= 0.0 : !crossed) continue;

            float along = mix(near, far, (float(step) - 0.5) / 3.0);
            float open = beam_at(step == 0 ? spot : from + ray * along, index);
            total += open * (step == 0 ? vec2(facing, 0.0) : vec2(0.0, stride));
        }
    }

    return u_lamp * beam_power * total * vec2(1.0, beam_haze);
}
