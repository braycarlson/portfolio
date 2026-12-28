uniform float u_layer;
uniform highp sampler3D u_noise;

in vec2 v_spot;
out vec4 o_value;

const float PERIOD = 2.0;

void main() {
    vec3 at = vec3(v_spot, u_layer) * PERIOD;
    vec3 pull = texture(u_noise, at + vec3(0.31, 0.0, 0.73)).gba - 0.5;
    at += pull * vec3(0.50, 0.32, 0.50);
    float broad = texture(u_noise, at).r;
    vec3 curl = texture(u_noise, at * 2.0 + pull * 0.7).gba - 0.5;
    float fine = texture(u_noise, at * 2.5 + curl * 0.45).r;
    float wisp = 1.0 - abs(texture(u_noise, at * 5.5 + curl * 0.90).r * 2.0 - 1.0) * 2.2;
    float mixed = broad * 0.48 + fine * 0.38 + wisp * 0.14;
    o_value = vec4(smoothstep(0.41, 0.72, mixed));
}
