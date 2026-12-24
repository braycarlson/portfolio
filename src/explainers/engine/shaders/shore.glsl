float shore_at(vec2 place) {
    vec2 inside = smoothstep(vec2(0.0), vec2(0.08), place)
        * (1.0 - smoothstep(vec2(0.92), vec2(1.0), place));

    return inside.x * inside.y;
}
