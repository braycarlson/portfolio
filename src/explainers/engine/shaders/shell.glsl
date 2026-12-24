vec4 shell(vec3 normal, vec3 ray, float glow) {
    float facing = min(abs(dot(normal, ray)), 1.0);
    float single = mirror_share(facing);
    float both = 2.0 * single / (1.0 + single);
    vec3 bounced = reflect(ray, dot(normal, ray) > 0.0 ? -normal : normal);
    vec3 seen = bounced.y > 0.0 ? sky(bounced) : sky(vec3(bounced.x, -bounced.y, bounced.z)) * 0.12;
    float veil = 0.022 / max(facing, 0.10);

    return vec4(
        both * (seen + cold_light * key_bright * window(bounced, 0.03)) + warm_light * glow * veil,
        (1.0 - both) * exp(-0.03 / max(facing, 0.08))
    );
}
