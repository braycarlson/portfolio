const int beam_steps = 11;

vec3 prop_air(vec3 ray, float limit, float jitter) {
    float near;
    float far;

    if (!beam_span(u_eye, ray, limit, near, far)) return vec3(0.0);

    float stride = (far - near) / float(beam_steps);
    float total = 0.0;

    for (int index = u_first; index < beam_steps; index += 1) {
        vec3 spot = u_eye + ray * (near + (float(index) + jitter) * stride);
        float light = beam_at(spot);

        if (light > 0.0) {
            float drift = swell(
                spot * vec3(0.55, 1.1, 1.1) + vec3(u_time * 0.16, u_time * 0.03, 0.0)
            );

            float grain = swell(spot * vec3(1.6, 3.0, 3.0) + vec3(u_time * 0.30, 0.0, u_time * 0.05));
            total += light * mix(0.35, 1.45, drift) * mix(0.70, 1.30, grain);
        }
    }

    return warm_light * u_lamp * total * stride * 0.034;
}

vec3 prop_glow(vec3 from, vec3 ray, float limit) {
    float near;
    float far;

    if (!beam_span(from, ray, limit, near, far)) return vec3(0.0);

    float stride = (far - near) / 5.0;
    vec3 total = vec3(0.0);

    for (int index = u_first; index < 5; index += 1) {
        float along = near + (float(index) + 0.5) * stride;

        total += beam_at(from + ray * along)
            * vec3(1.0, along, along * along + stride * stride / 12.0);
    }

    return u_lamp * total * stride * 0.034;
}
