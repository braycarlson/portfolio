flat in uvec4 v_above;
flat in uvec4 v_below;

Hit trace(vec3 from, vec3 ray, bool under, float surge, uvec3 seen) {
    Hit hit = Hit(under ? 3.0 : seen_far, 0, nothing, vec3(0.0), 0.0, vec3(0.0, 1.0, 0.0));
    hit_stones(from, ray, seen.x, hit);
    hit_balls(from, ray, seen.y & (plinth_bit - 1u), hit);

    if (!under) hit_water(from, ray, surge, hit);

    settle_hit(from, ray, hit);

    if ((seen.y & plinth_bit) != 0u) hit_plinth(from, ray, hit);
    if (seen.z != 0u) hit_props(from, ray, seen.z, hit);

    return hit;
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

Look look_at(vec2 screen) {
    vec3 from = u_eye;
    vec3 ray = ray_at(screen);
    uvec3 bits = uvec3(v_above.xy, v_below.z & prop_bits);
    float share = 1.0;
    vec3 total = vec3(0.0);
    vec3 below_from = vec3(0.0);
    vec3 below_ray = vec3(0.0);
    float below_share = 0.0;
    float below_wide = 0.0;
    float blur = 0.0;
    float footprint = 0.0;
    float reach = seen_far;
    float surge = surge_in(v_below);
    float wet = 0.0;

    for (int bounce = u_first; bounce < 3; bounce += 1) {
        bool under = bounce == 2;

        if (under) {
            from = below_from;
            ray = below_ray;
            bits = uvec3(v_below.xy, v_below.w & prop_bits);
            share = below_share;
            footprint = below_wide;
        }

        if (share < 0.002) continue;

        Hit hit = trace(from, ray, under, surge, bits);
        vec3 spot = from + ray * hit.far;
        vec3 seen = under ? vec3(0.0) : sky(ray);
        vec3 bounced = ray;
        float wide = footprint + hit.far * u_footprint;
        float mirror = 0.0;
        vec3 base = vec3(0.0);
        vec3 face = vec3(0.0);

        if (hit.kind == water) {
            hit.normal = rippled_at(spot.xz, hit.local.yz, ray, wide, 0.0);
            bounced = reflect(ray, hit.normal);
            bounced = normalize(vec3(bounced.x, abs(bounced.y), bounced.z));
            mirror = 0.02 + 0.98 * pow(1.0 - clamp(dot(-ray, hit.normal), 0.0, 1.0), 5.0);
            seen = bounce == 0
                ? vec3(0.0)
                : water_at(spot) + (sky(bounced) + key_glare(bounced, glare_soft)) * mirror;
        } else if (hit.kind != nothing) {
            Skin skin = skin_at(hit, spot, wide);
            Light light = light_at(hit, spot + skin.normal * 0.006, skin.normal);
            float gloss = is_glossy(hit.kind) ? 1.0 : skin.wet;
            bounced = reflect(ray, skin.normal);
            mirror = hit.kind == mirrored ? 0.90 : gloss * mirror_share(dot(-ray, skin.normal));
            base = skin.base;
            face = skin.normal;
            seen = skin.base * light.all + skin.glow;

            seen += key_glare(bounced, mix(0.12, 0.03, gloss))
                * light.keyed
                * (hit.kind == mirrored ? 0.0 : mirror);

            seen += key_glare(bounced, 0.45) * light.keyed * skin.sheen;

            if (bounce > 0) seen += mirror * sky(bounced) * step(0.0, bounced.y);
        } else {
            seen += wet > 0.0 && !under ? key_glare(ray, glare_soft) : vec3(0.0);
        }

        float far = min(hit.far, 60.0);
        bool polished = bounce == 1 && wet == 0.0;
        vec2 beams = prop_beams(from, ray, polished ? far : 0.0, spot + face * 0.006, face);
        seen += warm_light * beams.x * base;

        if (under) {
            vec3 dim = exp(-water_dark * (hit.far - 0.8 * min(spot.y, 0.0)));

            total += share
                * (hit.kind == nothing ? water_at(from) : seen * dim + water_at(from) * (1.0 - dim));

            break;
        }

        float through = 1.0;
        vec3 glass = vec3(0.0);

        if ((bits.y & bowl_bit) != 0u) glass = glass_at(from, ray, hit.far, footprint, through);

        float fade = hit.kind == nothing ? 1.0 : exp(-hit.far * haze_dense);
        seen = mix(sky(vec3(ray.x, 0.0, ray.z)), seen, fade) * through + glass;

        if (bounce == 0) {
            total = seen;
            blur = blur_at(spot, glass);
            reach = hit.far;
            wet = hit.kind == water ? mirror : 0.0;

            if (hit.kind == water) {
                below_from = spot;
                below_ray = refract(ray, hit.normal, 0.75);
                below_share = (1.0 - mirror) * fade * through;
                below_wide = wide;
            }
        } else {
            seen += air_glow(from, ray, far) + warm_light * beams.y;

            if (wet > 0.0 && (bits.y & glow_bit) != 0u) seen += glow_at(from, ray, far);

            total += share * seen;
        }

        bool glossy = is_glossy(hit.kind);
        share = mirror * fade * through;
        from = spot + hit.normal * (glossy ? 0.004 : 0.002);
        ray = bounced;
        surge = surge > 0.0 ? u_surge : 0.0;
        bits = hit.kind == water ? uvec3(v_above.zw, v_below.z >> 16u) : seen_from(from, ray);
        footprint = hit.kind == stone ? wide + 0.22 : wide * (glossy ? 3.0 : 1.0);
    }

    return Look(blur, total, reach, wet);
}
