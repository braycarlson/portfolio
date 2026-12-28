uniform sampler2D u_depth;
uniform sampler2D u_picture;

in vec2 v_spot;

out vec4 color;

void main() {
    vec2 step = 0.5 / vec2(textureSize(u_picture, 0));
    vec3 sum = vec3(0.0);
    float amount = 1.0;

    for (int i = 0; i < 4; i += 1) {
        vec2 spot = v_spot + step * vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0);
        sum += min(texture(u_picture, spot).rgb, vec3(24.0));
        amount = min(amount, blurred(measure(texture(u_depth, spot).r)));
    }

    color = vec4(sum * 0.25, amount);
}
