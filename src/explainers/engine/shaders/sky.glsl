const vec3 sky_back = vec3(0.4512, 0.0, -0.8924);
const vec3 sky_band = vec3(0.041, 0.055, 0.079);
const vec3 sky_top = vec3(0.0070, 0.0100, 0.0150);

vec3 sky(vec3 ray) {
    float toward = 0.5 + 0.5 * dot(ray, sky_back) / max(length(ray.xz), 0.001);

    return sky_top + sky_band * exp(-5.0 * max(ray.y, 0.0)) * mix(0.3, 1.0, toward);
}

vec3 sky_light(vec3 normal) {
    float back = dot(normal, sky_back);

    float band = 0.0819
        + 0.0250 * normal.y
        + 0.0334 * back
        - 0.0531 * normal.y * normal.y
        + 0.0121 * normal.y * back;

    return sky_top * (0.5 + 0.5 * normal.y) + sky_band * max(band, 0.0);
}

float window(vec3 ray, float soft) {
    float ahead = dot(ray, key_ray);

    if (ahead <= 0.0) return 0.0;

    vec2 spot = abs(vec2(dot(ray, key_side), dot(ray, key_rise)) / ahead);
    vec2 inside = 1.0 - smoothstep(key_half - soft, key_half + soft, spot);

    return inside.x * inside.y;
}

float mirror_share(float facing) {
    return 0.04 + 0.96 * pow(1.0 - clamp(facing, 0.0, 1.0), 5.0);
}

vec3 key_glare(vec3 ray, float soft) {
    return cold_light * key_bright * window(ray, soft);
}
