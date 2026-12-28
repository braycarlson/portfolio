uniform vec4 u_cube;
uniform vec2 u_cube_span;
uniform vec4 u_cube_turn;

float past_cube(vec3 from, vec3 to, float source) {
    if (u_cube.w <= 0.0) return 1.0;

    float share = (u_cube.x - from.x) / (to.x - from.x);

    if (share <= 0.0 || share >= 1.0) return 1.0;

    vec2 spot = mix(from.yz, to.yz, share) - u_cube.yz;
    float soft = max(source * share, 0.006);
    vec2 beyond = abs(spot) - u_cube_span;
    float away = length(max(beyond, 0.0)) + min(max(beyond.x, beyond.y), 0.0);

    return smoothstep(-soft, soft, away);
}

float lamp_past_cube(vec3 spot, vec3 to, float source) {
    return mix(1.0, past_cube(spot, to, source), smoothstep(0.0, 2.4, glass_center.x - u_cube.x));
}
