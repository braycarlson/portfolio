in vec2 v_corner;
flat in float v_share;

out vec4 color;

void main() {
    float near = clamp(1.0 - dot(v_corner, v_corner), 0.0, 1.0);
    color = vec4(0.0, 0.0, 0.0, smoothstep(0.0, 0.55, near) * v_share);
}
