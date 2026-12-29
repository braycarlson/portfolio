const int breeze_total = 7;
const vec4 breeze[breeze_total] = vec4[breeze_total](
    vec4(6.26, 3.05, 14.45, 0.0052),
    vec4(6.10, 8.10, 17.44, 0.0046),
    vec4(13.60, 3.10, 20.45, 0.0036),
    vec4(11.90, 15.10, 24.02, 0.0026),
    vec4(26.20, 4.90, 28.27, 0.0018),
    vec4(21.60, 27.40, 32.35, 0.0012),
    vec4(47.10, 11.20, 38.10, 0.0008)
);
const float glare_soft = 0.09;
const float seen_far = 400.0;
const float sunken_far = 3.0;
const float surge_room = 0.3;
const float surge_share = 0.5;
const float surge_steep = 1.6;
const int surge_steps = 48;
const float surge_stride = 0.025;
const vec3 water_body = vec3(0.0014, 0.0030, 0.0038);
const vec3 water_dark = vec3(3.9, 3.1, 2.8);
const float wet_least = 0.02;

uniform int u_open_count;
uniform vec4 u_pond;
uniform float u_surge;
uniform sampler2D u_wave;

vec4 wave_at(vec2 spot, bool surging) {
    vec2 place = (spot - u_pond.xy) / (u_pond.zw - u_pond.xy);
    vec4 wave = vec4(textureLod(u_wave, place, 0.0).xyz, seen_far);

    if (!surging) return wave;

    for (int index = u_first; index < u_open_count; index += 1) {
        vec3 home = u_homes[index].xyz;
        vec2 apart = spot - home.xy;
        float far = max(length(apart), 1.0e-4);

        if (home.z > 0.0) wave.w = min(wave.w, abs(far - home.z - wake_lip));
        if (far - home.z >= wake_apart) continue;

        wave.xyz += part_of(wake_at(apart, index), near_at(far, home.z), apart / far);
    }

    return wave;
}

vec3 reach_water(vec3 from, vec3 ray, float limit, float surge) {
    if (ray.y >= 0.0) return vec3(limit, 0.0, 0.0);

    bool surging = surge > 0.0;
    float reach = max((surge - from.y) / ray.y, 0.0);
    vec2 above = vec2(0.0, 1.0);
    vec2 below = vec2(-1.0, 0.0);
    int total = surging ? surge_steps : 2;
    vec2 slope = vec2(0.0);

    for (int guard = u_first; guard < total; guard += 1) {
        vec3 spot = from + ray * reach;
        vec4 wave = wave_at(spot.xz, surging);
        float gap = spot.y - wave.x;
        slope = wave.yz;

        if (abs(gap) < 0.001 || (gap > 0.0 && reach >= limit)) break;

        if (!surging) {
            reach -= gap / ray.y;
            continue;
        }

        if (gap > 0.0) {
            above = vec2(reach, gap);
        } else {
            below = vec2(reach, gap);
        }

        if (below.x >= 0.0) {
            float share = clamp(above.y / (above.y - below.y), 0.1, 0.9);
            reach = mix(above.x, below.x, share);
        } else {
            float falls = dot(slope, ray.xz) - ray.y;
            float safe = gap / (surge_steep * length(ray.xz) - ray.y);
            float room = min(surge_stride + surge_share * wave.w, max(safe, surge_room));
            reach += clamp(falls > 0.0 ? gap / falls : room, min(safe, room), room);
        }
    }

    return vec3(min(max(reach, 0.0), limit), slope);
}

vec2 breeze_at(vec2 spot, float footprint, vec3 smear) {
    float bend = swell(vec3(spot * 0.55, u_time * 0.12)) * 9.0;

    float gust = smoothstep(
        0.30,
        0.80,
        swell(vec3(spot * 0.17 - u_time * vec2(0.10, 0.05), u_time * 0.05))
    );

    vec2 slope = vec2(0.0);

    for (int index = u_first; index < breeze_total; index += 1) {
        vec4 wave = breeze[index];
        float tight = length(wave.xy);

        if (footprint * tight >= 1.6) break;

        float turn = dot(wave.xy, spot) - wave.z * u_time * 0.5 + bend * (1.0 + 0.3 * float(index));

        float slant = dot(wave.xy, smear.xy);

        slope += wave.xy
            / tight
            * wave.w
            * cos(turn)
            * (1.0 - smoothstep(0.35, 1.6, footprint * tight))
            * exp(-0.125 * (tight * tight * smear.z + slant * slant));
    }

    return slope * mix(0.35, 2.0, gust);
}

vec3 rippled_at(vec2 spot, vec2 steep, vec3 ray, float footprint, float blurred) {
    float wide = footprint * blurred;
    vec3 smear = vec3(ray.xz * wide / min(ray.y, -1.0e-3), wide * wide);
    vec2 slope = steep + breeze_at(spot, footprint, smear);

    return normalize(vec3(-slope.x, 1.0, -slope.y));
}

vec3 bounced_by_water(vec3 ray, vec3 normal) {
    vec3 bounced = reflect(ray, normal);

    return normalize(vec3(bounced.x, abs(bounced.y), bounced.z));
}

float wet_share(vec3 ray, vec3 normal) {
    return wet_least + (1.0 - wet_least) * pow(1.0 - clamp(dot(-ray, normal), 0.0, 1.0), 5.0);
}

vec3 water_at(vec3 spot) {
    vec3 toward = glass_center - spot;
    float apart = dot(toward, toward);
    float steep = max(toward.y, 0.0) / ((1.0 + apart) * sqrt(apart));

    return water_body * (cold_light * key_power * 0.6 + warm_light * u_lamp * lamp_power * steep);
}
