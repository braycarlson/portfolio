flat in uvec4 v_above;
flat in uvec4 v_below;

vec3 look_at(vec2 screen, out float blur, out float reach, out float wet) {
    vec3 ray = ray_at(screen);
    uvec3 bits = uvec3(v_above.xy, v_below.z & prop_bits);

    trace(u_eye, ray, seen_far, false, surge_in(v_below), bits);

    vec3 spot = u_eye + ray * hit_far;
    float wide = hit_far * u_footprint;
    vec3 seen = sky(ray);
    reach = hit_far;
    wet = 0.0;

    if (hit_kind == water) {
        vec3 normal = rippled_at(spot.xz, hit_local.yz, ray, wide, 0.0);
        vec3 above = mirrored_sky(spot, bounced_by_water(ray, normal), v_above.w);
        wet = wet_share(ray, normal);
        seen = mix(water_at(spot), above, wet);
    } else if (hit_kind != nothing) {
        take_skin(spot, wide);
        bool bounces = hit_kind == mirrored || (is_glossy(hit_kind) && prop_bounce());
        wet = bounces ? wet_glossy : 0.0;

        vec2 beams = prop_beams(u_eye, ray, 0.0, spot + skin_normal * 0.006, skin_normal);
        seen = face_at(ray, spot) + warm_light * beams.x * skin_base;
    }

    float fade = hit_kind == nothing ? 1.0 : exp(-reach * haze_dense);
    float through = 1.0;
    vec3 glass = vec3(0.0);

    if ((bits.y & bowl_bit) != 0u) glass = glass_at(u_eye, ray, reach, 0.0, through);

    blur = blur_at(spot, glass);

    return mix(sky(vec3(ray.x, 0.0, ray.z)), seen, fade) * through + glass;
}
