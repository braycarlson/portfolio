const float beam_haze = 0.0175;
const float beam_power = 2.6;

uniform int u_beam_count;
uniform vec4 u_beam_ways[beam_total];
uniform vec4 u_mirror_faces[mirror_total];
uniform vec4 u_mirrors[mirror_total];

float past_mirrors(vec3 from, vec3 to, int spared, float source) {
    float open = 1.0;

    for (int index = u_first; index < mirror_total; index += 1) {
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
    return through_walls(spot, to, source) * past_mirrors(spot, to, -1, source);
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
            soft = 0.015 + 0.012 * far;
            walked += far;
            open *= 1.0 - smoothstep(mirror_size - soft, mirror_size + soft, distance(met, center));
            open *= smoothstep(-0.02, 0.04, met.y);
        } else {
            float share = (hole_spot.x - spot.x) / (glass_center.x - spot.x);

            if (share <= 0.0 || share >= 1.0) return 0.0;

            met = mix(spot, glass_center, share);
            soft = 0.015 + 0.075 * share;
            open *= 1.0 - smoothstep(hole_size - soft, hole_size + soft, distance(met, hole_spot));
            walked += distance(spot, met);
            met = mix(spot, met, 0.96);
        }

        if (open < 0.002) return 0.0;

        for (int other = u_first; other < u_ball_count; other += 1) {
            open *= past_ball(spot, met, u_balls[other], 0.02);
        }

        open *= past_mirrors(spot, met, leg - 1, 0.02) * through_walls(spot, met, 0.02);

        if (leg <= 0) break;

        spot = met;
    }

    float apart = beam_far / max(glass_center.x - spot.x, 1.0);

    return open * apart * apart * exp(-0.018 * walked);
}

bool beam_span(vec3 from, vec3 ray, float limit, int index, out float near, out float far) {
    vec3 way = u_beam_ways[index].xyz;
    vec3 start = index == 0 ? hole_spot : u_mirrors[index - 1].xyz;
    vec3 facing = index == 0 ? way : u_mirror_faces[index - 1].xyz;
    float size = (index == 0 ? hole_size : mirror_size) + beam_edge;
    float widen = index == 0 ? hole_widens : beam_widens;
    vec3 apart = from - start;
    float along = dot(apart, way);
    float pace = dot(ray, way);
    vec3 off = apart - way * along;
    vec3 drift = ray - way * pace;
    float wide = size + widen * along;
    float a = dot(drift, drift) - widen * widen * pace * pace;
    float b = dot(off, drift) - widen * pace * wide;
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
