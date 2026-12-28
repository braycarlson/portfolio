uniform vec4 u_beam_tint;
uniform float u_time;

in vec2 v_corner;
flat in vec4 v_shape;

out vec4 color;

void main() {
    float across = v_corner.x * 2.0 - 1.0;
    float side = 1.0 - across * across;
    float strands = 0.62 + 0.38 * sin(v_corner.x * v_shape.z + v_shape.w * 9.0 + sin(u_time * 0.21 + v_shape.w) * 1.4);
    float ends = smoothstep(0.0, 0.32, v_corner.y) * (1.0 - smoothstep(0.70, 1.0, v_corner.y));
    float breath = 0.78 + 0.22 * sin(u_time * 0.33 + v_shape.w * 5.0);
    color = vec4(u_beam_tint.rgb * u_beam_tint.a * v_shape.y * side * side * strands * ends * breath, 0.0);
}
