uniform float u_fade;
uniform float u_glow;
uniform float u_time;
uniform sampler2D u_picture;
uniform sampler2D u_soft;

in vec2 v_spot;
out vec4 o_color;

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

vec3 press(vec3 light) {
    float peak = max(light.r, max(light.g, light.b));

    if (peak < 0.72) return light;

    float squeezed = 1.0 - 0.0784 / (peak + 0.28 - 0.72);
    vec3 kept = light * squeezed / peak;
    float pale = 1.0 - 1.0 / (0.22 * (peak - squeezed) + 1.0);

    return mix(kept, vec3(squeezed), pale);
}

float scatter(vec2 spot) {
    return fract(sin(dot(spot, vec2(12.9898, 78.233)) + u_time * 7.13) * 43758.5453);
}

void main() {
    vec3 light = texture(u_picture, v_spot).rgb;
    vec3 soft = read_soft(1.0) * 0.30 + read_soft(2.5) * 0.30 + read_soft(4.0) * 0.24 + read_soft(5.2) * 0.16;
    light = (light + soft * u_glow) * u_fade;
    vec2 away = (v_spot - 0.5) * vec2(1.05, 1.0);
    light *= 1.0 - smoothstep(0.35, 0.95, length(away)) * 0.45;
    vec3 color = pow(clamp(press(light), 0.0, 1.0), vec3(1.0 / 2.2));
    float grain = scatter(gl_FragCoord.xy) + scatter(gl_FragCoord.xy + 17.0) - 1.0;
    color += grain * mix(0.016, 0.006, color.b);
    o_color = vec4(color, 1.0);
}
