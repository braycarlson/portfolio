in vec2 v_corner;
in vec3 v_place;
flat in vec4 v_tint;

out vec4 color;

void main() {
    float far = dot(v_corner, v_corner);
    float near = clamp(1.0 - far, 0.0, 1.0);
    float glow = near * near * (0.10 + 0.90 * exp(-far * 14.0)) * smoothstep(-6.0, 26.0, v_place.y);
    color = vec4(v_tint.rgb * v_tint.a * glow, 0.0);
}
