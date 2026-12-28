uniform sampler2D u_picture;

in vec2 v_spot;
out vec4 o_light;

void main() {
    vec2 apart = 1.0 / vec2(textureSize(u_picture, 0));
    vec3 total = textureLod(u_picture, v_spot + apart, 0.0).rgb;
    total += textureLod(u_picture, v_spot - apart, 0.0).rgb;
    total += textureLod(u_picture, v_spot + vec2(apart.x, -apart.y), 0.0).rgb;
    total += textureLod(u_picture, v_spot + vec2(-apart.x, apart.y), 0.0).rgb;
    o_light = vec4(total * 0.25, 1.0);
}
