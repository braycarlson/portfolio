flat in uvec4 v_above;
flat in uvec4 v_below;

vec3 look_at(vec2 screen, out float blur, out float reach, out float wet) {
    vec3 from = u_eye;
    vec3 ray = ray_at(screen);
    uvec3 bits = uvec3(v_above.xy, v_below.z & prop_bits);
    float share = 1.0;
    vec3 total = vec3(0.0);
    vec3 below_from = vec3(0.0);
    vec3 below_ray = vec3(0.0);
    float below_share = 0.0;
    float below_wide = 0.0;
    float footprint = 0.0;
    float surge = surge_in(v_below);
    blur = 0.0;
    reach = seen_far;
    wet = 0.0;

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

        trace(from, ray, under ? sunken_far : seen_far, under, surge, bits);

        vec3 spot = from + ray * hit_far;
        vec3 seen = under ? vec3(0.0) : sky(ray);
        vec3 bounced = ray;
        float wide = footprint + hit_far * u_footprint;
        float mirror = 0.0;
        vec3 base = vec3(0.0);
        vec3 face = vec3(0.0);

        if (hit_kind == water) {
            hit_normal = rippled_at(spot.xz, hit_local.yz, ray, wide, 0.0);
            bounced = bounced_by_water(ray, hit_normal);
            mirror = wet_share(ray, hit_normal);
            seen = bounce == 0
                ? vec3(0.0)
                : water_at(spot) + (sky(bounced) + key_glare(bounced, glare_soft)) * mirror;
        } else if (hit_kind != nothing) {
            float keyed;

            take_skin(spot, wide);

            vec3 light = light_at(spot + skin_normal * 0.006, skin_normal, keyed);
            float gloss = is_glossy(hit_kind) ? 1.0 : skin_wet;
            bounced = reflect(ray, skin_normal);
            mirror = hit_kind == mirrored ? 0.90 : gloss * mirror_share(dot(-ray, skin_normal));
            base = skin_base;
            face = skin_normal;
            seen = skin_base * light + skin_glow;

            seen += key_glare(bounced, mix(0.12, 0.03, gloss))
                * keyed
                * (hit_kind == mirrored ? 0.0 : mirror);

            seen += key_glare(bounced, 0.45) * keyed * skin_sheen;

            if (bounce > 0) seen += mirror * sky(bounced) * step(0.0, bounced.y);
        } else {
            seen += wet > 0.0 && !under ? key_glare(ray, glare_soft) : vec3(0.0);
        }

        float far = min(hit_far, 60.0);
        bool polished = bounce == 1 && wet <= 0.0;
        vec2 beams = prop_beams(from, ray, polished ? far : 0.0, spot + face * 0.006, face);
        seen += warm_light * beams.x * base;

        if (under) {
            vec3 dim = exp(-water_dark * (hit_far - 0.8 * min(spot.y, 0.0)));

            total += share
                * (hit_kind == nothing ? water_at(from) : seen * dim + water_at(from) * (1.0 - dim));

            break;
        }

        float through = 1.0;
        vec3 glass = vec3(0.0);

        if ((bits.y & bowl_bit) != 0u) glass = glass_at(from, ray, hit_far, footprint, through);

        float fade = hit_kind == nothing ? 1.0 : exp(-hit_far * haze_dense);
        seen = mix(sky(vec3(ray.x, 0.0, ray.z)), seen, fade) * through + glass;

        if (bounce == 0) {
            total = seen;
            blur = blur_at(spot, glass);
            reach = hit_far;
            wet = hit_kind == water ? mirror : 0.0;

            if (hit_kind == water) {
                below_from = spot;
                below_ray = refract(ray, hit_normal, 0.75);
                below_share = (1.0 - mirror) * fade * through;
                below_wide = wide;
            }
        } else {
            seen += air_glow(from, ray, far) + warm_light * beams.y;

            if (wet > 0.0 && (bits.y & glow_bit) != 0u) seen += glow_at(from, ray, far);

            total += share * seen;
        }

        bool glossy = is_glossy(hit_kind);
        share = mirror * fade * through;
        from = spot + hit_normal * (glossy ? 0.004 : 0.002);
        ray = bounced;
        surge = surge > 0.0 ? u_surge : 0.0;
        bits = hit_kind == water ? uvec3(v_above.zw, v_below.z >> 16u) : seen_from(from, ray);
        footprint = hit_kind == stone ? wide + 0.22 : wide * (glossy ? 3.0 : 1.0);
    }

    return total;
}
