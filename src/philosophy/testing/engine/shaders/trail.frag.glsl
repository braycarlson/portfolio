in vec2 v_spot;
flat in vec3 v_dashes;
flat in float v_long;
flat in vec4 v_manner;
flat in vec4 v_tint;

out vec4 color;

void main() {
    float dash = v_dashes.y * 0.5;
    float every = v_dashes.z;
    float along = v_dashes.x + v_spot.x - dash;
    float gap = abs(mod(along + every * 0.5, every) - every * 0.5) - dash;
    float over = abs(v_spot.x - clamp(v_spot.x, 0.0, v_long));
    float off = length(vec2(max(gap, over), v_spot.y)) / v_manner.x;
    float near = clamp(1.0 - off, 0.0, 1.0);
    float glow = near * near * near * 0.34 + 1.0 - smoothstep(0.13, 0.24, off);
    color = vec4(v_tint.rgb * v_tint.a * glow, 0.0);
}
