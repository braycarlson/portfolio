in vec2 v_screen;
out vec4 color;

uniform vec4 u_lulls[lull_total];
uniform vec4 u_pond;

void main() {
    vec2 place = v_screen * 0.5 + 0.5;
    vec2 spot = mix(u_pond.xy, u_pond.zw, place);
    vec3 total = vec3(0.0);

    for (int index = 0; index < lull_total; index += 1) {
        vec4 lull = u_lulls[index];
        float turn = dot(lull.xy, spot) + lull.z;
        total += lull.w * vec3(sin(turn), cos(turn) * lull.xy);
    }

    color = vec4(total * shore_at(place), 0.0);
}
