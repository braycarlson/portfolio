uniform float u_layer;

in vec2 v_spot;
out vec4 o_value;

void main() {
    vec3 place = vec3(v_spot, u_layer);
    o_value = vec4(
        layer(place, 4, 1u, 5) + 0.5,
        layer(place, 3, 11u, 3) + 0.5,
        layer(place, 3, 23u, 3) + 0.5,
        layer(place, 3, 37u, 3) + 0.5
    );
}
