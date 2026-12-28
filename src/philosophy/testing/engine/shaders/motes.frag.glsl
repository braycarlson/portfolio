in vec2 v_corner;
flat in vec3 v_color;
flat in float v_soft;

out vec4 color;

void main() {
    float near = clamp(1.0 - dot(v_corner, v_corner), 0.0, 1.0);
    float crisp = smoothstep(0.80, 0.90, near) * 5.0 + near * near * near * 0.55;
    float soft = smoothstep(0.0, 0.8, near) * 0.62;
    color = vec4(v_color * mix(crisp, soft, v_soft), 0.0);
}
