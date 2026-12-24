const float rim_wide = 0.5 * glass_thick;

uniform float u_footprint;
uniform float u_glass;

vec3 air_glow(vec3 from, vec3 ray, float far) {
    vec3 start = from - glass_center;
    float along = dot(start, ray);
    float aside = sqrt(max(dot(start, start) - along * along, 0.0) + 1.0);
    float sweep = (atan((far + along) / aside) - atan(along / aside)) / aside;

    return warm_light * u_lamp * lamp_power * sweep * 0.0009;
}

float rim_echo(vec3 spot, vec3 ray, float footprint) {
    if (ray.y <= 0.001) return 0.0;

    vec2 above = spot.xz - ray.xz * spot.y / ray.y;
    float off = abs(length(above) - glass_radius + rim_wide);
    float wide = max(rim_wide / max(ray.y, 0.15), footprint * 3.0);

    return exp(-off * off / (wide * wide)) * min(rim_wide * 2.0 / wide, 1.0);
}

float rim_seen(vec3 start, vec3 ray, float limit, float footprint) {
    float middle = -dot(start, ray);
    float reach = max(middle - glass_radius - 0.2, 0.0);
    float closest = 1.0;

    for (int index = u_first; index < 22; index += 1) {
        vec3 spot = start + ray * reach;
        float away = length(vec2(length(spot.xz) - glass_radius + rim_wide, spot.y));

        if (reach < limit) closest = min(closest, away);

        reach += max(away * 0.92, 0.012);
    }

    float wide = max(rim_wide, (footprint + max(middle, 0.0) * u_footprint) * 0.8);
    float line = closest / wide;

    return exp(-line * line * 0.8) * rim_wide / wide;
}

vec3 glass_at(vec3 from, vec3 ray, float limit, float footprint, out float through) {
    vec3 start = from - glass_center + vec3(0.0, u_sunk, 0.0);
    float middle = -dot(start, ray);
    float aside = dot(start, start) - middle * middle;
    vec3 total = vec3(0.0);
    through = 1.0;

    if (u_glass <= 0.0 || aside > (glass_radius + 0.2) * (glass_radius + 0.2)) return total;

    float inner = glass_radius * glass_radius - aside;

    if (inner > 0.0) {
        inner = sqrt(inner);

        for (int side = u_first; side < 2; side += 1) {
            float reach = middle + (float(side) * 2.0 - 1.0) * inner;
            vec3 spot = start + ray * reach;

            if (reach > 0.0 && reach < limit && spot.y < 0.0) {
                vec3 normal = spot / glass_radius;
                vec4 wall = shell(normal, ray, u_lamp);
                float share = 2.0 * mirror_share(abs(dot(normal, ray)));

                float echo = side == 1
                    ? rim_echo(spot, reflect(ray, normal), footprint + reach * u_footprint)
                    : 0.0;

                float limb = exp(-inner * inner / 0.030) * smoothstep(-1.0, -0.1, normal.y);

                total += through
                    * (wall.rgb + warm_light * u_lamp * (rim_bright * share * echo + 0.55 * limb));

                through *= wall.a;
            }
        }
    }

    return total
        + (warm_light * u_lamp * rim_bright + cold_light * 0.35)
            * rim_seen(start, ray, limit, footprint);
}
