void trace(vec3 from, vec3 ray, float limit, bool dry, float surge, uvec3 seen) {
    take_hit(limit, 0, nothing, vec3(0.0), 0.0, vec3(0.0, 1.0, 0.0));
    hit_stones(from, ray, seen.x);
    hit_balls(from, ray, seen.y & (plinth_bit - 1u));

    if (!dry) hit_water(from, ray, surge);

    settle_hit(from, ray);

    if ((seen.y & plinth_bit) != 0u) hit_plinth(from, ray);
    if (seen.z != 0u) hit_props(from, ray, seen.z);
}

uvec3 seen_from(vec3 from, vec3 ray) {
    vec3 size = vec3(0.5 * (u_stone_span.zw - u_stone_span.xy), stone_roam).xzy;
    vec3 start = from - vec3(0.5 * (u_stone_span.xy + u_stone_span.zw), stone_top - stone_deep).xzy;
    float near;
    float far;
    vec3 normal;

    uint stones = enter_box(start, ray, size, near, far, normal)
        ? 0xffffffffu >> uint(stone_total - u_stone_count)
        : 0u;

    return uvec3(
        u_stone_count > 0 ? stones : 0u,
        ((1u << uint(u_ball_count)) - 1u) | plinth_bit | bowl_bit | glow_bit,
        prop_bits
    );
}
