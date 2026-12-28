uniform sampler2D u_soft;

in vec2 v_spot;
out vec4 o_glow;

vec3 read_soft(float level) {
    vec2 apart = exp2(level) / vec2(textureSize(u_soft, 0)) * 0.7;
    vec3 total = textureLod(u_soft, v_spot, level).rgb * 0.25;
    total += textureLod(u_soft, v_spot + vec2(apart.x, 0.0), level).rgb * 0.125;
    total += textureLod(u_soft, v_spot - vec2(apart.x, 0.0), level).rgb * 0.125;
    total += textureLod(u_soft, v_spot + vec2(0.0, apart.y), level).rgb * 0.125;
    total += textureLod(u_soft, v_spot - vec2(0.0, apart.y), level).rgb * 0.125;
    total += textureLod(u_soft, v_spot + apart, level).rgb * 0.0625;
    total += textureLod(u_soft, v_spot - apart, level).rgb * 0.0625;
    total += textureLod(u_soft, v_spot + vec2(apart.x, -apart.y), level).rgb * 0.0625;
    total += textureLod(u_soft, v_spot + vec2(-apart.x, apart.y), level).rgb * 0.0625;

    return total;
}

void main() {
    vec3 near = read_soft(0.0) * 0.30 + read_soft(1.5) * 0.30;
    o_glow = vec4(near + read_soft(3.0) * 0.24 + read_soft(4.2) * 0.16, 1.0);
}
