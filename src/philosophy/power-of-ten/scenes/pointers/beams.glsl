const float beam_haze = 0.0175;
const float beam_power = 2.6;

uniform int u_beam_count;
uniform vec4 u_beam_shades[2 * beam_total];
uniform int u_beam_turns;
uniform vec4 u_beam_ways[beam_total];
uniform vec4 u_mirror_faces[mirror_total];
uniform vec4 u_mirrors[mirror_total];

float past_mirrors(vec3 from, vec3 to, ivec2 span, int spared, float source) {
    float open = 1.0;

    for (int index = span.x; index < span.y; index += 1) {
        if (index == spared || u_mirrors[index].w < 0.5) continue;

        vec3 facing = u_mirror_faces[index].xyz;
        vec3 way = to - from;
        float share = dot(u_mirrors[index].xyz - from, facing) / dot(way, facing);

        if (share <= 0.0005 || share >= 0.9995) continue;

        float soft = max(source * share, 0.012);

        open *= smoothstep(
            -soft,
            soft,
            distance(from + way * share, u_mirrors[index].xyz) - mirror_size - mirror_rim
        );
    }

    return open;
}

float lamp_past(vec3 spot, vec3 to, float source) {
    ivec2 span = ivec2(u_first, mirror_total);

    return through_walls(spot, to, source) * past_mirrors(spot, to, span, -1, source);
}

float past_shades(vec3 from, vec3 to, vec4 shades, int spared, float open) {
    ivec3 ends = ivec3(shades.xyz);

    for (int index = u_first; index < ends.x; index += 1) {
        open *= past_ball(from, to, u_balls[index], shade_soft);
    }

    float past = past_mirrors(from, to, ends.yz, spared, shade_soft);

    if (shades.w > 0.0) past *= through_walls(from, to, shade_soft);

    return open * past;
}

float beam_at(vec3 spot, int index) {
    float open = 1.0;
    float walked = 0.0;

    for (int turn = u_first; turn < beam_total; turn += 1) {
        int leg = index - turn;
        vec3 met = glass_center;
        float soft = 0.03;

        if (leg > 0) {
            vec3 way = u_beam_ways[leg].xyz;
            vec3 facing = u_mirror_faces[leg - 1].xyz;
            vec3 center = u_mirrors[leg - 1].xyz;
            float far = dot(spot - center, facing) / dot(way, facing);

            if (far <= 0.0) return 0.0;

            met = spot - way * far;
            soft = beam_soft + beam_softens * far;
            walked += far;
            open *= 1.0 - smoothstep(mirror_size - soft, mirror_size + soft, distance(met, center));
            open *= smoothstep(-0.02, 0.04, met.y);
        } else {
            float share = (hole_spot.x - spot.x) / (glass_center.x - spot.x);

            if (share <= 0.0 || share >= 1.0) return 0.0;

            met = mix(spot, glass_center, share);
            soft = beam_soft + hole_softens * share;
            open *= 1.0 - smoothstep(hole_size - soft, hole_size + soft, distance(met, hole_spot));
            walked += distance(spot, met);
            met = mix(spot, met, hole_near);
        }

        if (open < 0.002) return 0.0;

        if (turn < u_beam_turns) {
            open = past_shades(spot, met, u_beam_shades[2 * leg + min(turn, 1)], leg - 1, open);
        }

        if (leg <= 0) break;

        spot = met;
    }

    float apart = beam_far / max(glass_center.x - spot.x, 1.0);

    return open * apart * apart * exp(-0.018 * walked);
}

vec2 beam_shape(int index) {
    return index == 0
        ? vec2(hole_size + beam_edge, hole_widens)
        : vec2(mirror_size + beam_edge, beam_widens);
}

vec3 beam_start(int index) {
    return index == 0 ? hole_spot : u_mirrors[index - 1].xyz;
}

bool in_beam(vec3 spot, int index) {
    vec2 shape = beam_shape(index);
    vec3 way = u_beam_ways[index].xyz;
    vec3 apart = spot - beam_start(index);
    float along = dot(apart, way);
    vec3 off = apart - way * along;
    float wide = shape.x + shape.y * along;

    return dot(off, off) < wide * wide;
}

bool beam_span(vec3 from, vec3 ray, float limit, int index, out float near, out float far) {
    vec2 shape = beam_shape(index);
    vec3 way = u_beam_ways[index].xyz;
    vec3 facing = index == 0 ? way : u_mirror_faces[index - 1].xyz;
    vec3 apart = from - beam_start(index);
    float along = dot(apart, way);
    float pace = dot(ray, way);
    vec3 off = apart - way * along;
    vec3 drift = ray - way * pace;
    float wide = shape.x + shape.y * along;
    float a = dot(drift, drift) - shape.y * shape.y * pace * pace;
    float b = dot(off, drift) - shape.y * pace * wide;
    float inner = b * b - a * (dot(off, off) - wide * wide);
    near = 0.0;
    far = 0.0;

    if (inner <= 0.0 || a < 1.0e-5) return false;

    inner = sqrt(inner);
    near = max((-b - inner) / a, 0.0);
    far = min((-b + inner) / a, limit);

    float ahead = dot(apart, facing);
    float rise = dot(ray, facing);

    if (rise > 0.0) near = max(near, -ahead / rise);
    else far = min(far, -ahead / min(rise, -1.0e-6));

    return near < far && along + pace * 0.5 * (near + far) < beam_long;
}

float beam_ahead(vec3 ray, int index) {
    float turn = 1.0 + 0.6 * dot(ray, u_beam_ways[index].xyz);

    return 0.8 / turn;
}
