vec3 mirrored_plain(vec3 bounced) {
    return bounced.y > 0.0 ? sky(bounced) : vec3(0.0);
}

float mirror_at(vec3 ray) {
    if (hit_kind == mirrored) return 0.90;

    return (is_glossy(hit_kind) ? 1.0 : skin_wet) * mirror_share(dot(-ray, skin_normal));
}

vec3 face_at(vec3 ray, vec3 spot) {
    float keyed;
    vec3 light = light_at(spot + skin_normal * 0.006, skin_normal, keyed);
    float gloss = is_glossy(hit_kind) ? 1.0 : skin_wet;
    float mirror = mirror_at(ray);
    vec3 bounced = reflect(ray, skin_normal);
    vec3 seen = skin_base * light + skin_glow;

    seen += key_glare(bounced, mix(0.12, 0.03, gloss))
        * keyed
        * (hit_kind == mirrored ? 0.0 : mirror);

    seen += key_glare(bounced, 0.45) * keyed * skin_sheen;

    return seen + mirror * mirrored_plain(bounced);
}
