uniform vec4 u_crack;
uniform vec4 u_half_turns[2];
uniform vec4 u_halves[2];

const float bends[8] = float[8](0.17, 0.05, 0.13, -0.04, 0.06, -0.11, -0.02, -0.15);
const float bend_deep = 2.0 * stone_half / 7.0;

vec2 crack_at(float deep) {
    float place = clamp((stone_half - deep) / bend_deep, 0.0, 6.999);
    int index = int(place);
    float from = bends[index];
    float to = bends[index + 1];

    return vec2(mix(from, to, fract(place)), (from - to) / bend_deep);
}

float away_from(vec2 spot, vec2 from, vec2 to) {
    vec2 way = to - from;
    float share = clamp(dot(spot - from, way) / dot(way, way), 0.0, 1.0);

    return distance(spot, from + way * share);
}

float dark_at(float away, float wide, float footprint) {
    float soft = max(footprint * 0.6, 0.0015);

    return min(wide / (footprint * 0.35), 1.0) * (1.0 - smoothstep(wide - soft, wide + soft, away));
}

float stone_wear(Hit hit, float footprint) {
    if (hit.index != int(u_crack.w) || u_crack.y <= 0.0) return 0.0;

    vec2 spot = hit.local.xz;
    vec2 ragged = vec2(swell(vec3(spot * 19.0, 3.0)), swell(vec3(spot * 19.0, 9.0))) - 0.5;
    vec2 home = spot + ragged * 0.030;
    vec2 bend = crack_at(home.y);
    float along = 0.5 - 0.5 * home.y / stone_half;
    float left = u_crack.x - along;

    float wide = u_crack.y
        * smoothstep(0.0, 0.42, left)
        * (0.72 + 0.56 * swell(vec3(spot * 11.0, 5.0)));

    float dark = left > 0.0
        ? dark_at(abs(home.x - bend.x) / sqrt(1.0 + bend.y * bend.y), wide, footprint)
        : 0.0;

    float grown = smoothstep(0.58, 1.05, u_crack.x);

    if (grown > 0.0) {
        vec2 first = vec2(0.13, stone_half - 2.0 * bend_deep);
        vec2 second = vec2(0.06, stone_half - 4.0 * bend_deep);
        vec2 third = vec2(-0.11, stone_half - 5.0 * bend_deep);
        float thin = u_crack.y * 0.55 * grown;

        dark = max(
            dark,
            dark_at(away_from(home, first, first + vec2(0.27, -0.10) * grown), thin, footprint)
        );

        dark = max(
            dark,
            dark_at(away_from(home, second, second + vec2(0.21, -0.17) * grown), thin, footprint)
        );

        dark = max(
            dark,
            dark_at(away_from(home, third, third + vec2(-0.30, 0.09) * grown), thin, footprint)
        );
    }

    return dark;
}

void hit_half(vec3 from, vec3 ray, int index, inout Hit hit) {
    vec4 turn = u_half_turns[index];
    vec3 apart = from - u_halves[index].xyz;

    if (!meets(apart, ray, stone_half * 1.3, hit.far)) return;

    float side = index == 0 ? -1.0 : 1.0;
    vec4 back = vec4(-turn.xyz, turn.w);
    vec3 start = turned(apart, back) + vec3(side * 0.5 * stone_half, 0.0, 0.0);
    vec3 way = turned(ray, back);
    vec3 size = vec3(stone_half, stone_deep, stone_half);
    float near;
    float far;
    vec3 normal;

    if (!enter_box(start, way, size, near, far, normal) || near <= 0.0 || near > hit.far) return;

    vec3 spot = start + way * near;
    int kind = stone;
    float look = u_crack.z;

    if (side * (spot.x - crack_at(spot.z).x) < 0.0) {
        float reach = far;
        float slope = 0.0;
        kind = broken;
        look = 0.34;

        for (int part = u_first; part < 7; part += 1) {
            float edge = stone_half - float(part) * bend_deep;
            float lean = (bends[part] - bends[part + 1]) / bend_deep;

            float share = (bends[part] + lean * (start.z - edge) - start.x)
                / (way.x - lean * way.z);

            float deep = start.z + way.z * share;

            if (share > near && share < reach && deep <= edge && deep >= edge - bend_deep) {
                reach = share;
                slope = lean;
            }
        }

        if (reach >= far || reach > hit.far) return;

        near = reach;
        spot = start + way * near;
        normal = normalize(vec3(-side, 0.0, side * slope));
    } else {
        normal = soften_box(normal, spot, size, 0.03);
    }

    hit = Hit(near, int(u_crack.w), kind, spot, look, turned(normal, turn));
}

void hit_props(vec3 from, vec3 ray, uint seen, inout Hit hit) {
    for (int index = u_first; index < 2; index += 1) {
        if (((seen >> index) & 1u) != 0u) hit_half(from, ray, index, hit);
    }
}
