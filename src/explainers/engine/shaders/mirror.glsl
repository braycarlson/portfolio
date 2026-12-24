uniform sampler2D u_glow;

vec3 glow_at(vec3 spot, vec3 ray, float far) {
    vec3 met = spot + ray * min(glass_center.y / max(ray.y, 1.0e-4), 60.0);
    vec4 seen = project(vec3(met.x, -met.y, met.z));
    vec3 glow = textureLod(u_glow, seen.xy / seen.w * 0.5 + 0.5, 0.0).rgb;
    float ahead = (far * glow.x - glow.y) / max(3.46 * glow.z, 1.0e-6);

    return warm_light * glow.x * clamp(0.5 + ahead, 0.0, 1.0);
}
