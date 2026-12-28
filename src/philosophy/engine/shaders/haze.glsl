uniform sampler2D u_fog;

vec3 haze_at(vec2 screen, float limit) {
    ivec2 size = textureSize(u_fog, 0);
    vec2 place = (screen * 0.5 + 0.5) * vec2(size) - 0.5;
    vec2 part = fract(place);
    ivec2 cell = ivec2(floor(place));
    vec3 total = vec3(0.0);
    float weight = 0.0;

    for (int index = 0; index < 4; index += 1) {
        ivec2 corner = ivec2(index & 1, index >> 1);
        vec4 tap = texelFetch(u_fog, clamp(cell + corner, ivec2(0), size - 1), 0);
        vec2 beside = mix(1.0 - part, part, vec2(corner));

        float share = beside.x * beside.y * exp(-abs(tap.a - limit) / (0.04 * limit + 0.05))
            + 1.0e-4;

        total += tap.rgb * share;
        weight += share;
    }

    return total / weight;
}
