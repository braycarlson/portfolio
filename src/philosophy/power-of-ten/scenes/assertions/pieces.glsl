uniform float u_crack;
uniform vec4 u_piece_spot[piece_total];
uniform vec4 u_piece_turn[piece_total];

float crack_width(vec3 spot, float torn) {
    float away = length(vec3(cube_half - spot.x, abs(spot.yz) - 0.7));

    return mix(0.021, 0.0025, smoothstep(0.1, 2.0, away))
        * (0.35 + 1.3 * torn)
        * smoothstep(0.0, 0.5, u_crack - away);
}

float roughness(vec3 spot, float torn) {
    return (swell(spot * 1.9 + 7.0) - 0.5) * 0.12
        + (swell(spot * 5.2 + 3.0) - 0.5) * 0.075
        + (torn - 0.5) * 0.024;
}

float cut_away(vec3 spot, int cut, float rough) {
    return dot(cut_planes[cut].xyz, spot) - cut_planes[cut].w + rough * cut_looks[cut].x;
}

float cut_side(int index, int cut) {
    return float((piece_above[index] >> cut) & 1) - float((piece_below[index] >> cut) & 1);
}

float piece_depth(vec3 spot, int index) {
    float torn = swell(spot * 14.0);
    float rough = roughness(spot, torn);
    float width = crack_width(spot, torn);
    float least = 9.0;

    int cuts = piece_above[index] | piece_below[index];

    for (int guard = u_first; guard < cut_total; guard += 1) {
        if (cuts == 0) break;

        int cut = lowest_of(uint(cuts));
        cuts &= cuts - 1;

        least = min(
            least,
            cut_side(index, cut) * cut_away(spot, cut, rough) - width * cut_looks[cut].y
        );
    }

    return least;
}

void hit_pieces(vec3 from, vec3 ray, uint seen, inout Hit hit) {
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

        if (!meets(start, ray, piece_homes[index].w, hit.far)) continue;

        vec4 back = vec4(-u_piece_turn[index].xyz, u_piece_turn[index].w);
        vec3 own = turned(start, back) + piece_homes[index].xyz;
        vec3 way = turned(ray, back);

        if (!enter_box(own, way, vec3(cube_half), near, far, normal)) continue;

        float skin = near;
        near = max(near, 0.0);
        far = min(far, hit.far);

        for (int cut = u_first; cut < cut_total; cut += 1) {
            float side = cut_side(index, cut);

            if (side != 0.0) {
                float away = side * cut_away(own, cut, 0.0) + 0.11;
                float slope = side * dot(cut_planes[cut].xyz, way);

                if (slope < 0.0) far = min(far, -away / slope);
                else near = max(near, -away / max(slope, 0.00001));
            }
        }

        float walked = near;

        for (int guard = u_first; guard < 34; guard += 1) {
            if (walked > far) break;

            vec3 spot = own + way * walked;
            float left = piece_depth(spot, index);

            if (left > 0.0 || (guard == 33 && left > -0.03)) {
                best = index;
                inner = walked > skin + 0.002;
                place = spot;
                face = normal;
                hit.far = walked;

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

    for (int corner = u_first; corner < 4; corner += 1) {
        vec3 lean = vec3(
            (corner & 1) == 0 ? 1.0 : -1.0,
            (corner & 2) == 0 ? 1.0 : -1.0,
            corner == 0 || corner == 3 ? 1.0 : -1.0
        );

        float left = piece_depth(place + lean * 0.005, best);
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
        hit = Hit(hit.far, 0, broken, place, shade, turned(-inward, u_piece_turn[best]));
    } else {
        float worn = smoothstep(0.46, 0.66, swell(place * 9.0 + 13.0));

        float edge = (1.0 - smoothstep(0.0, 0.012 + 0.020 * worn, here))
            * smoothstep(0.0, 0.004, width);

        float hair = max(0.006, hit.far * u_footprint * 0.8);

        float line = exp(-here * here / (hair * hair))
            * smoothstep(0.0, 0.002, width)
            * (1.0 - u_piece_spot[best].w);

        vec3 bevel = -inward * edge * (0.15 + 0.6 * worn);
        bevel.x = min(bevel.x, 0.0);
        vec3 lean = normalize(soften_box(face, place, vec3(cube_half), 0.055) + bevel);
        hit = Hit(hit.far, 0, cube, place, line, turned(lean, u_piece_turn[best]));
    }
}
