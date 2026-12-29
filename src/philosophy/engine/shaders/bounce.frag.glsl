flat in uvec4 v_above;
flat in uvec4 v_below;
out vec4 color;

uniform int u_kind;
uniform vec2 u_pixel;

uvec3 way_bits;
vec3 way_from;
float way_limit;
vec3 way_plain;
vec3 way_ray;
float way_share;
float way_wide;

void leave_eye(vec3 ray, float reach) {
    way_bits = uvec3(0u, v_above.y & (plinth_bit - 1u), v_below.z & prop_bits);
    way_from = u_eye;
    way_limit = reach * 1.01 + 0.1;
    way_plain = vec3(0.0);
    way_ray = ray;
    way_share = 1.0;
    way_wide = 0.0;
}

void leave_solid() {
    bool glossy = is_glossy(hit_kind);
    skin_normal = hit_normal;
    skin_wet = 0.0;
    way_share = mirror_at(way_ray) * exp(-hit_far * haze_dense);
    way_from += way_ray * hit_far + hit_normal * (glossy ? 0.004 : 0.002);
    way_ray = reflect(way_ray, hit_normal);
    way_bits = seen_from(way_from, way_ray);
    way_limit = seen_far;
    way_plain = mirrored_plain(way_ray);
    way_wide = hit_far * u_footprint * (glossy ? 3.0 : 1.0);
}

void leave_water(vec3 ray, float reach) {
    float fade = exp(-reach * haze_dense);
    vec3 spot = u_eye + ray * reach;
    vec4 wave = wave_at(spot.xz, surge_in(v_below) > 0.0);
    way_wide = reach * u_footprint;
    vec3 normal = rippled_at(spot.xz, wave.yz, ray, way_wide, 0.0);
    float wet = wet_share(ray, normal);

    if (u_kind == kind_sunken) {
        way_bits = uvec3(v_below.xy, v_below.w & prop_bits);
        way_from = spot;
        way_limit = sunken_far;
        way_plain = water_at(spot);
        way_ray = refract(ray, normal, 0.75);
        way_share = (1.0 - wet) * fade;
    } else {
        way_bits = uvec3(v_above.zw, v_below.z >> 16u);
        way_from = spot + normal * 0.002;
        way_limit = seen_far;
        way_ray = bounced_by_water(ray, normal);
        way_plain = mirrored_sky(spot, way_ray, v_above.w);
        way_share = wet * fade;
    }
}

vec3 light_through_air(vec3 seen, float beam) {
    float far = min(hit_far, 60.0);
    float fade = hit_kind == nothing ? 1.0 : exp(-hit_far * haze_dense);
    float through = 1.0;
    vec3 glass = vec3(0.0);

    if ((way_bits.y & bowl_bit) != 0u) {
        glass = glass_at(way_from, way_ray, hit_far, way_wide, through);
    }

    seen = mix(sky(vec3(way_ray.x, 0.0, way_ray.z)), seen, fade) * through + glass;
    seen += air_glow(way_from, way_ray, far) + warm_light * beam;

    if (u_kind == kind_mirrored && (way_bits.y & glow_bit) != 0u) {
        seen += glow_at(way_from, way_ray, far);
    }

    return seen;
}

vec3 light_from() {
    bool solid = u_kind == kind_glossy;
    vec3 spot = way_from + way_ray * hit_far;
    vec3 seen;

    if (hit_kind == water) {
        float wide = way_wide + hit_far * u_footprint;
        vec3 normal = rippled_at(spot.xz, hit_local.yz, way_ray, wide, 0.0);
        vec3 bounced = bounced_by_water(way_ray, normal);

        seen = water_at(spot)
            + (sky(bounced) + key_glare(bounced, glare_soft)) * wet_share(way_ray, normal);
    } else if (hit_kind != nothing) {
        seen = face_at(way_ray, spot);
    } else if (u_kind == kind_sunken) {
        return way_plain;
    } else {
        seen = sky(way_ray) + (solid ? vec3(0.0) : key_glare(way_ray, glare_soft));
    }

    vec2 beams = vec2(0.0);

    if (solid || hit_kind != nothing) {
        float crossed = solid ? min(hit_far, 60.0) : 0.0;
        beams = prop_beams(way_from, way_ray, crossed, spot + skin_normal * 0.006, skin_normal);
        seen += warm_light * beams.x * skin_base;
    }

    if (u_kind != kind_sunken) return light_through_air(seen, beams.y);

    return mix(way_plain, seen, exp(-water_dark * (hit_far - 0.8 * min(spot.y, 0.0))));
}

void main() {
    float mixed = texelFetch(u_reach, ivec2(gl_FragCoord.xy), 0).x;
    float reach = unpack_reach(mixed).x;
    bool solid = u_kind == kind_glossy;
    bool wanted = solid ? is_reach_glossy(mixed) : is_reach_wet(mixed);

    if (!wanted || reach > 0.9 * seen_far) discard;

    vec3 ray = ray_at(gl_FragCoord.xy * u_pixel - 1.0);

    if (solid) {
        leave_eye(ray, reach);
    } else {
        leave_water(ray, reach);
    }

    for (int turn = u_first; turn < 2; turn += 1) {
        bool last = !solid || turn > 0;
        bool dry = !solid || !last;
        float surge = !dry && surge_in(v_below) > 0.0 ? u_surge : 0.0;

        if (way_share <= 0.0) discard;

        trace(way_from, way_ray, way_limit, dry, surge, way_bits);

        if (last) break;

        leave_solid();
    }

    take_skin(way_from + way_ray * hit_far, way_wide + hit_far * u_footprint);
    color = vec4(way_share * (light_from() - way_plain), 0.0);
}
