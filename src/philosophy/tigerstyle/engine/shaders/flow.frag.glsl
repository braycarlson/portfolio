uniform float u_layer;

in vec2 v_spot;
out vec4 o_value;

void main() {
    vec3 place = vec3(v_spot, u_layer);
    vec3 a = noise(place, 3, 101u).xyz;
    vec3 b = noise(place, 3, 211u).xyz;
    vec3 c = noise(place, 3, 307u).xyz;
    vec3 curl = vec3(c.y - b.z, a.z - c.x, b.x - a.y);
    o_value = vec4(curl * 0.32 / FLOW_MOST * 0.5 + 0.5, 1.0);
}
