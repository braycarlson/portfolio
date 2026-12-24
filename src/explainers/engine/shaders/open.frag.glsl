flat in uvec4 v_above;
flat in uvec4 v_below;

Look look_at(vec2 screen) {
    vec3 ray = ray_at(screen);
    vec3 light = sky(vec3(ray.x, max(ray.y, 0.0), ray.z));
    vec3 met = reach_water(u_eye, ray, seen_far, surge_in(v_below));
    float reach = met.x;
    vec3 spot = u_eye + ray * reach;
    float blur = blur_at(spot, vec3(0.0));
    float wet = 0.0;

    if (reach < seen_far) {
        vec3 normal = rippled_at(spot.xz, met.yz, ray, reach * u_footprint, abs(blur) * u_widest);
        vec3 bounced = reflect(ray, normal);
        bounced = normalize(vec3(bounced.x, abs(bounced.y), bounced.z));
        wet = 0.02 + 0.98 * pow(1.0 - clamp(dot(-ray, normal), 0.0, 1.0), 5.0);

        float fade = exp(-reach * haze_dense);
        vec3 above = sky(bounced) + key_glare(bounced, glare_soft) + air_glow(spot, bounced, 60.0);

        if ((v_above.w & glow_bit) != 0u) above += glow_at(spot, bounced, seen_far);

        light = mix(light, mix(water_at(spot), above, wet), fade);
    }

    return Look(blur, light, reach, wet);
}
