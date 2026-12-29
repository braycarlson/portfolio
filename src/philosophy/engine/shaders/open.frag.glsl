flat in uvec4 v_above;
flat in uvec4 v_below;

vec3 look_at(vec2 screen, out float blur, out float reach, out float wet) {
    vec3 ray = ray_at(screen);
    vec3 light = sky(vec3(ray.x, max(ray.y, 0.0), ray.z));
    vec3 met = reach_water(u_eye, ray, seen_far, surge_in(v_below));
    reach = met.x;
    vec3 spot = u_eye + ray * reach;
    blur = blur_at(spot, vec3(0.0));
    wet = 0.0;

    if (reach < seen_far) {
        vec3 normal = rippled_at(spot.xz, met.yz, ray, reach * u_footprint, abs(blur) * u_widest);
        vec3 above = mirrored_sky(spot, bounced_by_water(ray, normal), v_above.w);
        float fade = exp(-reach * haze_dense);
        wet = wet_share(ray, normal);
        light = mix(light, mix(water_at(spot), above, wet), fade);
    }

    return light;
}
