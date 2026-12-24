uniform float u_layer;

in vec2 v_spot;
out vec4 o_value;

const float APART = 0.004;

vec3 read(vec3 place) {
    return vec3(noise(place, 3, 101u), noise(place, 3, 211u), noise(place, 3, 307u));
}

void main() {
    vec3 place = vec3(v_spot, u_layer);
    vec3 x = read(place + vec3(APART, 0.0, 0.0)) - read(place - vec3(APART, 0.0, 0.0));
    vec3 y = read(place + vec3(0.0, APART, 0.0)) - read(place - vec3(0.0, APART, 0.0));
    vec3 z = read(place + vec3(0.0, 0.0, APART)) - read(place - vec3(0.0, 0.0, APART));
    vec3 curl = vec3(y.z - z.y, z.x - x.z, x.y - y.x) / (2.0 * APART);
    o_value = vec4(curl * 0.32, 1.0);
}
