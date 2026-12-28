const float lit_area = 4.0 * stone_half * stone_half / 3.14159;
const vec3 lit_light = vec3(1.0, 0.66, 0.34);

uniform float u_damp;
uniform int u_lit_count;
uniform vec4 u_lit[stone_total];

struct Light {
    vec3 all;
    float keyed;
};

vec3 lean_at(vec3 home) {
    return vec3(swell(home + 5.0), swell(home + 11.0), swell(home + 17.0)) - 0.5;
}

float marble_at(vec3 home) {
    float bend = 1.7 * swell(home * 1.3 + 3.0)
        + 0.7 * swell(home * 3.1 + 9.0)
        + 0.28 * swell(home * 7.3 + 1.0);

    float streak = 1.0 - abs(2.0 * fract(dot(home, vec3(0.42, 0.55, 0.36)) + bend) - 1.0);
    float cloud = swell(home * 2.3 + 6.0);

    return 1.0
        - 0.10 * cloud
        - 0.20 * cloud * pow(streak, 7.0)
        - 0.07 * smoothstep(0.55, 1.0, streak);
}

vec3 stone_light(vec3 spot, vec3 normal) {
    float total = 0.0;

    for (int index = u_first; index < u_lit_count; index += 1) {
        vec4 lamp = u_lit[index];
        vec3 toward = lamp.xyz - spot;
        float far = dot(toward, toward);
        float near = inversesqrt(far);
        toward *= near;

        total += lamp.w
            * lit_area
            / (far + lit_area)
            * max(-toward.y, 0.0)
            * leaning(dot(normal, toward), min(stone_half * near, 1.0));
    }

    return lit_light * total;
}

Skin skin_at(Hit hit, vec3 spot, float footprint) {
    Skin skin = Skin(vec3(0.0), vec3(0.0), hit.normal, 0.0, 0.0);

    if (hit.kind == wall) {
        vec3 home = hit.local + vec3(float(hit.index) * 9.0, 0.0, 0.0);
        float near = 1.0 - smoothstep(0.006, 0.030, footprint);
        float broad = swell(home * vec3(0.9, 0.55, 0.9));
        float cloud = swell(home * vec3(2.6, 1.5, 2.6) + 3.0);
        float stain = swell(home * vec3(5.5, 0.7, 5.5) + 8.0);
        float grit = mix(0.5, swell(home * 34.0) * 0.6 + swell(home * 71.0) * 0.4, near);
        float pit = smoothstep(0.80, 0.93, swell(home * 13.0 + 21.0)) * near;

        float mixed = 0.60
            + 0.34 * broad
            + 0.24 * cloud
            + 0.16 * stain
            + 0.20 * (grit - 0.5)
            - 0.24 * pit;

        float soaked = hit.index == plinth_index ? u_damp : wall_damp(hit.index);

        float run = smoothstep(
            0.0,
            0.35,
            soaked * 1.75 - 0.30 - 0.55 * stain - 0.30 * cloud - 0.08 * max(spot.y, 0.0)
        );

        float damp = max(1.0 - smoothstep(0.04, 0.26 + 0.40 * stain, spot.y), run);

        skin.base = mix(vec3(0.190, 0.200, 0.210), vec3(0.222, 0.224, 0.222), cloud)
            * mixed
            * mix(1.0, 0.40, damp);

        skin.normal = normalize(hit.normal + lean_at(home * 34.0) * 0.085 * near);
        skin.wet = 0.35 * damp + 0.45 * run;

        if (hit.index == plinth_index && hit.normal.y > 0.9) {
            float off = length(hit.local.xz);

            skin.glow = warm_light
                * u_lamp
                * 7.0
                * (1.0 - smoothstep(0.30 - footprint, 0.31 + footprint, off));
        }
    } else if (hit.kind == stone) {
        float turn = float(hit.index) * 2.399;

        vec3 home = vec3(
            cos(turn) * hit.local.x - sin(turn) * hit.local.z,
            hit.local.y,
            sin(turn) * hit.local.x + cos(turn) * hit.local.z
        );

        home += vec3(float(hit.index) * 1.7 - 7.7, 3.0, 5.0);
        float cloud = swell(home * 2.1 + 5.0);
        float layer = dot(home, vec3(1.35, 0.9, 0.35)) + 0.85 * cloud + 0.28 * swell(home * 5.2);
        float band = smoothstep(0.24, 0.76, swell(vec3(layer * 3.1, 2.5, 7.5)));
        float close = 1.0 - smoothstep(0.010, 0.045, footprint);
        float strata = mix(0.5, swell(vec3(layer * 17.0, 1.5, 4.5)), close);
        float grain = mix(0.5, swell(home * 27.0), close);
        float seam = 1.0 - smoothstep(0.0, 0.035 + footprint, abs(fract(layer * 0.83) - 0.5));
        float wear = stone_wear(hit, footprint);
        float damp = 1.0 - smoothstep(0.0, 0.05, spot.y);
        vec3 rock = mix(
            vec3(0.098, 0.110, 0.126),
            vec3(0.192, 0.200, 0.208),
            0.65 * band + 0.35 * strata
        );

        skin.base = rock * (0.84 + 0.32 * grain) * (1.0 - 0.95 * wear) * (1.0 - 0.35 * damp);
        skin.wet = mix(0.5, 1.0, damp) * (1.0 - wear);
        skin.normal = normalize(hit.normal + lean_at(home * 9.0) * 0.022);

        if (hit.look > 0.0) {
            vec2 beside = abs(hit.local.xz) / stone_half;
            float core = 0.42 + 1.05 * exp(-1.9 * dot(beside, beside));

            vec3 through = mix(
                vec3(1.0, 0.78, 0.50),
                vec3(1.0, 0.47, 0.15),
                clamp(1.05 * band - 0.1, 0.0, 1.0)
            );

            through *= (0.70 + 0.45 * strata)
                * (0.86 + 0.28 * grain)
                * (1.0 - 0.42 * seam)
                * mix(1.12, 0.74, band);

            vec3 side = vec3(1.0, 0.40, 0.11)
                * (0.34 + 0.3 * strata)
                * exp(5.0 * min(hit.local.y - stone_deep, 0.0));

            float top = step(0.5, abs(hit.local.y) - stone_deep + 0.505);
            skin.glow = hit.look * (1.0 - wear) * mix(side, 1.25 * through * core, top);
        }
    } else if (hit.kind == ball) {
        vec3 home = turned_back(hit.normal, u_ball_turns[hit.index]);
        vec3 center = u_balls[hit.index].xyz;
        float inside = 1.0 - smoothstep(0.05, 1.1, distance(center, glass_center));
        skin.base = vec3(0.80, 0.79, 0.77) * marble_at(home);

        skin.glow = warm_light
            * u_lamp
            * inside
            * (0.17 + 1.6 * exp(-1.9 * (spot.y - center.y + u_balls[hit.index].w)));
    } else if (hit.kind == cube) {
        skin.base = vec3(0.78, 0.77, 0.75) * (1.0 - 0.82 * hit.look) * marble_at(hit.local * 1.1);
    } else if (hit.kind == broken) {
        skin.normal = normalize(
            hit.normal + lean_at(hit.local * 26.0) * 0.22 + lean_at(hit.local * 61.0) * 0.16
        );

        skin.base = vec3(0.72, 0.71, 0.69) * (0.86 + 0.28 * swell(hit.local * 33.0)) * hit.look;
    } else if (hit.kind == special) {
        prop_skin(hit, footprint, skin);
    } else {
        skin.base = vec3(0.034, 0.036, 0.040);
    }

    return skin;
}

Light light_at(Hit hit, vec3 spot, vec3 normal) {
    vec3 to_lamp = glass_center - spot;
    float lamp_far = length(to_lamp);
    to_lamp /= lamp_far;
    float keyed = key_past(spot, hit.kind);
    float lamped = lamp_past(spot, glass_center, 0.6);
    float open = crowd_past(spot);
    vec3 bounced = vec3(0.0);

    for (int index = u_first; index < u_ball_count; index += 1) {
        if (hit.kind == ball && hit.index == index) continue;

        vec3 way = u_balls[index].xyz - spot;
        float size = u_balls[index].w;
        float far = dot(way, way);
        float near = inversesqrt(far);
        vec3 toward = way * near;
        float ahead = dot(way, to_lamp);
        float aside = sqrt(max(far - ahead * ahead, 0.0));

        float clear = smoothstep(0.0, 2.4, distance(u_balls[index].xyz, glass_center))
            * step(ahead, lamp_far);

        float share = min(size * size / far, 1.0)
            * leaning(dot(normal, toward), min(size * near, 1.0));

        float phase = max(0.5 - 0.5 * dot(toward, key_ray), 0.0);

        keyed *= 1.0
            - hides(vec2(dot(way, key_side), dot(way, key_rise)), dot(way, key_ray), size, key_half);

        lamped *= 1.0 - clear * hides(vec2(aside, 0.0), ahead, size, vec2(0.6 / lamp_far));
        open *= 1.0 - share * smoothstep(-size * near, size * near, toward.y);
        bounced += share * 0.52 * cold_light * key_power * phase * sqrt(phase);
    }

    float key = keyed
        * leaning(
            dot(normal, key_ray),
            length(key_half * vec2(dot(normal, key_side), dot(normal, key_rise)))
        );

    float lamp = lamped
        * leaning(dot(normal, to_lamp), min(0.9 / lamp_far, 1.0))
        / (1.0 + lamp_far * lamp_far);

    vec3 all = cold_light * key_power * key + warm_light * u_lamp * lamp_power * lamp;
    all += sky_light(normal) * open + bounced + stone_light(spot, normal);

    return Light(all, keyed);
}
