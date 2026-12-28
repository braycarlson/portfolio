uniform sampler2DArray u_colors;
uniform vec3 u_deep;
uniform float u_level;
uniform mat4 u_view;

in vec3 v_place;
in vec2 v_spot;
flat in vec4 v_cell;
flat in float v_glow;
flat in float v_page;

out vec4 color;

void main() {
    vec3 way = v_place - u_eye;
    vec3 ground = u_eye + way * (u_eye.y / max(u_eye.y - v_place.y, 1.0));
    vec3 water = sink(ground);

    if (find_water(ground.xz) < 0.0) discard;
    if (find_water(water.xz) < 0.0) discard;

    float row = floor(water.z * u_ground_slant);
    vec2 spot = floor(v_spot) + 0.5 + vec2(ripple(row), 0.0);

    if (spot.x < v_cell.x || spot.x > v_cell.x + v_cell.z) discard;

    vec4 seen = textureLod(u_colors, vec3(spot / PAGE, v_page), u_level);

    if (seen.a < 0.3) discard;

    float low = u_water_look.w;
    vec4 seat = u_view * vec4(water, 1.0);
    float share = u_water_look.z * exp((v_place.y + low) / 420.0) * show_share(ground, seat.z / seat.w * 0.5 + 0.5);
    vec3 above = vec3(v_place.x, -v_place.y - 2.0 * low, v_place.z - LAMP_NEAR);
    vec3 light = gather(above, vec3(0.0, 0.0, 1.0), vec4(0.0), 0.55) + max(v_glow, 0.0) * 0.16;
    share *= seen.a;
    color = vec4(haze(mix(u_deep, seen.rgb / seen.a * light, 0.82), water) * share, share);
}
