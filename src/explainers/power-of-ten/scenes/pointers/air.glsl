const int beam_steps = 5;

vec3 prop_air(vec3 ray, float limit, float jitter) {
    float total = 0.0;

    for (int index = u_first; index < u_beam_count; index += 1) {
        float near;
        float far;

        if (!beam_span(u_eye, ray, limit, index, near, far)) continue;

        float stride = (far - near) / float(beam_steps);
        float ahead = beam_ahead(ray, index);

        for (int step = u_first; step < beam_steps; step += 1) {
            vec3 spot = u_eye + ray * (near + (float(step) + jitter) * stride);
            float drift = swell(spot * vec3(0.7, 1.1, 0.7) + vec3(u_time * 0.14, u_time * 0.03, 0.0));
            float grain = swell(spot * vec3(2.1, 3.0, 2.1) + vec3(u_time * 0.26, 0.0, u_time * 0.05));

            total += beam_at(spot, index)
                * stride
                * ahead
                * mix(0.45, 1.55, drift)
                * mix(0.75, 1.25, grain);
        }
    }

    return warm_light * u_lamp * total * beam_haze * beam_power;
}

vec3 prop_glow(vec3 from, vec3 ray, float limit) {
    vec3 total = vec3(0.0);

    for (int index = u_first; index < u_beam_count; index += 1) {
        float near;
        float far;

        if (!beam_span(from, ray, limit, index, near, far)) continue;

        float stride = (far - near) / 3.0;

        for (int step = u_first; step < 3; step += 1) {
            float along = near + (float(step) + 0.5) * stride;
            float light = beam_at(from + ray * along, index) * stride * beam_ahead(ray, index);
            total += light * vec3(1.0, along, along * along + stride * stride / 12.0);
        }
    }

    return u_lamp * total * beam_haze * beam_power;
}
