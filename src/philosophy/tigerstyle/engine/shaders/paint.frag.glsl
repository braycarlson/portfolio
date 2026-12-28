uniform sampler2D u_grain;

in float v_across;
in float v_along;
in float v_blur;
in float v_fade;
in float v_wide;
centroid in vec3 v_light;
flat in float v_cover;
flat in float v_drawn;
flat in float v_gone;
flat in float v_long;
flat in float v_seed;
flat in float v_slide;
out vec4 o_light;

void main() {
    float from = v_seed * 17.0;
    float blur = clamp(v_blur, 0.0, 1.0);
    float side = min(abs(v_across), 1.0);
    float wide = max(v_wide, 0.0);
    float across = v_across * wide;
    float run = v_along - v_slide;
    float hairs = texture(u_grain, vec2(run * 0.022 + from, across * 1.30 + from * 0.37)).r;
    float fine = texture(u_grain, vec2(run * 0.050 + from, across * 3.10 + from * 0.71)).r;
    float ragged = texture(u_grain, vec2(run * 0.11 + from, from + sign(v_across) * 0.23)).b - 0.5;
    float tip = (hairs - 0.5) * 0.45 + (fine - 0.5) * 0.25;
    float left = v_long * v_drawn - v_along + (v_drawn < 1.0 ? tip : 0.0);
    float kept = v_gone > 0.0 ? v_along - v_long * v_gone * 1.05 + tip : 1.0;
    float end = min(v_along + 0.06, v_long - v_along + 0.04) + tip * 0.8;
    float edge = (1.0 - abs(v_across)) * wide * 0.5 + ragged * 0.075;
    float soft = max(fwidth(edge), 0.004);
    float cover = smoothstep(-soft, soft, edge) * smoothstep(-soft, soft, left);
    cover *= smoothstep(-soft, soft, kept) * smoothstep(-soft, soft, end);

    float tail = min(v_long * 0.34, 2.2) * (0.6 + 0.8 * fract(v_seed * 9.7));
    float dry = (1.0 - smoothstep(-0.1, tail, v_long - v_along)) * (wide > 0.12 ? 1.0 : 0.4);
    float worn = smoothstep(dry * 0.62 - 0.10, dry * 0.62 + 0.06, hairs * 0.65 + fine * 0.35 + 0.02);
    cover *= mix(1.0, worn, step(0.02, dry));
    cover *= smoothstep(-0.02, 0.06, v_fade) * v_cover;
    cover *= mix(1.0, 0.22 + 0.60 * side * side * side, blur);

    float body = 0.62 + 0.80 * smoothstep(0.22, 0.78, hairs * 0.6 + fine * 0.4);
    float ridge = (1.0 - smoothstep(0.0, 0.075, abs(edge - 0.035))) * 0.16;
    float turned = mix(0.34, 1.0, smoothstep(0.0, 0.75, v_fade));
    o_light = vec4(v_light * (body + ridge) * turned, 1.0) * cover;
}
