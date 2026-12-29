uniform float u_crack;
uniform vec4 u_piece_spot[piece_total];
uniform vec4 u_piece_turn[piece_total];

float crack_width(vec3 spot, float torn) {
    if (ray_second) return 0.0;

    float away = length(vec3(cube_half - spot.x, abs(spot.yz) - 0.7));

    return mix(0.021, 0.0025, smoothstep(0.1, 2.0, away))
        * (0.35 + 1.3 * torn)
        * smoothstep(0.0, 0.5, u_crack - away);
}

float roughness(vec3 spot, float torn) {
    if (ray_second) return 0.0;

    return (swell(spot * 1.9 + 7.0) - 0.5) * 0.12
        + (swell(spot * 5.2 + 3.0) - 0.5) * 0.075
        + (torn - 0.5) * 0.024;
}

float cut_away(vec3 spot, int cut, float rough) {
    return dot(cut_planes[cut].xyz, spot) - cut_planes[cut].w + rough * cut_looks[cut].x;
}

float least_of(vec3 values) {
    return min(min(values.x, values.y), values.z);
}

mat3 normals_of(int cut) {
    return mat3(cut_planes[cut].xyz, cut_planes[cut + 1].xyz, cut_planes[cut + 2].xyz);
}

vec3 cuts_away(vec3 spot, int cut) {
    vec3 places = vec3(cut_planes[cut].w, cut_planes[cut + 1].w, cut_planes[cut + 2].w);

    return spot * normals_of(cut) - places;
}

vec3 sides_in(int index, int cut) {
    ivec3 cuts = cut + ivec3(0, 1, 2);

    return vec3((ivec3(piece_above[index]) >> cuts) & 1)
        - vec3((ivec3(piece_below[index]) >> cuts) & 1);
}

mat3 sides_of(int index) {
    return mat3(sides_in(index, 0), sides_in(index, 3), sides_in(index, 6));
}

void clip_piece(vec3 own, vec3 way, vec3 sides, int cut, inout float near, inout float far) {
    vec3 away = sides * cuts_away(own, cut) + (ray_second ? 0.0 : 0.11);
    vec3 slope = sides * (way * normals_of(cut));
    bvec3 leaves = lessThan(slope, vec3(0.0));
    vec3 met = -away / mix(max(slope, vec3(0.00001)), slope, leaves);

    near = max(near, -least_of(-mix(met, vec3(near), leaves)));
    far = min(far, least_of(mix(vec3(far), met, leaves)));
}

float cuts_depth(vec3 spot, vec3 sides, int cut, float rough, float width) {
    vec3 roughs = vec3(cut_looks[cut].x, cut_looks[cut + 1].x, cut_looks[cut + 2].x);
    vec3 widths = vec3(cut_looks[cut].y, cut_looks[cut + 1].y, cut_looks[cut + 2].y);
    vec3 left = sides * (cuts_away(spot, cut) + rough * roughs) - width * widths;

    return least_of(mix(vec3(9.0), left, abs(sides)));
}

float piece_depth(vec3 spot, mat3 sides) {
    float torn = swell(spot * 14.0);
    float rough = roughness(spot, torn);
    float width = crack_width(spot, torn);

    return least_of(vec3(
        cuts_depth(spot, sides[0], 0, rough, width),
        cuts_depth(spot, sides[1], 3, rough, width),
        cuts_depth(spot, sides[2], 6, rough, width)
    ));
}

void hit_pieces(vec3 from, vec3 ray, uint seen) {
    int best = -1;
    bool inner = false;
    vec3 place = vec3(0.0);
    vec3 face = vec3(0.0);
    float near;
    float far;
    vec3 normal;

    seen &= (1u << uint(piece_total)) - 1u;

    for (int turn = u_first; turn < piece_total; turn += 1) {
        if (seen == 0u) break;

        int index = lowest_of(seen);
        seen &= seen - 1u;
        vec3 start = from - u_piece_spot[index].xyz;

        if (!meets(start, ray, piece_homes[index].w, hit_far)) continue;

        vec4 back = vec4(-u_piece_turn[index].xyz, u_piece_turn[index].w);
        vec3 own = turned(start, back) + piece_homes[index].xyz;
        vec3 way = turned(ray, back);

        if (!enter_box(own, way, vec3(cube_half), near, far, normal)) continue;

        float skin = near;
        near = max(near, 0.0);
        far = min(far, hit_far);

        mat3 sides = sides_of(index);
        clip_piece(own, way, sides[0], 0, near, far);
        clip_piece(own, way, sides[1], 3, near, far);
        clip_piece(own, way, sides[2], 6, near, far);

        float walked = near;

        for (int guard = u_first; guard < 34; guard += 1) {
            if (walked > far) break;

            vec3 spot = own + way * walked;
            float left = piece_depth(spot, sides);

            if (left > 0.0 || (guard == 33 && left > -0.03)) {
                best = index;
                inner = walked > skin + 0.002;
                place = spot;
                face = normal;
                hit_far = walked;

                if (multipass && !inner && u_piece_spot[index].w <= 0.0) seen = 0u;

                break;
            }

            walked += max(-left * 0.5, 0.003);
        }
    }

    if (best < 0) return;

    float torn = swell(place * 14.0);
    float width = crack_width(place, torn);
    float here = 0.0;
    vec3 inward = vec3(0.000001);
    mat3 sides = sides_of(best);

    for (int corner = u_first; corner < 4; corner += 1) {
        vec3 lean = vec3(
            (corner & 1) == 0 ? 1.0 : -1.0,
            (corner & 2) == 0 ? 1.0 : -1.0,
            corner == 0 || corner == 3 ? 1.0 : -1.0
        );

        float left = piece_depth(place + lean * 0.005, sides);
        here += 0.25 * left;
        inward += lean * left;
    }

    inward = normalize(inward);

    if (inner) {
        vec3 deep = cube_half - abs(place);
        float bare = u_piece_spot[best].w;
        float rough = roughness(place, torn);

        for (int chip = u_first; chip < chip_total; chip += 1) {
            bare = max(
                bare,
                u_piece_spot[chip].w
                    * (1.0 - smoothstep(0.06, 0.10, abs(cut_away(place, chip, rough))))
            );
        }

        float shade = exp(-max(min(min(deep.x, deep.y), deep.z), 0.0) / mix(0.022, 2.4, bare));
        take_hit(hit_far, 0, broken, place, shade, turned(-inward, u_piece_turn[best]));
    } else {
        float worn = smoothstep(0.46, 0.66, swell(place * 9.0 + 13.0));

        float edge = (1.0 - smoothstep(0.0, 0.012 + 0.020 * worn, here))
            * smoothstep(0.0, 0.004, width);

        float hair = max(0.006, hit_far * u_footprint * 0.8);

        float line = exp(-here * here / (hair * hair))
            * smoothstep(0.0, 0.002, width)
            * (1.0 - u_piece_spot[best].w);

        vec3 bevel = -inward * edge * (0.15 + 0.6 * worn);
        bevel.x = min(bevel.x, 0.0);
        vec3 lean = normalize(soften_box(face, place, vec3(cube_half), 0.055) + bevel);
        take_hit(hit_far, 0, cube, place, line, turned(lean, u_piece_turn[best]));
    }
}
