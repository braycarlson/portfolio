layout(location = 0) in vec4 a_place;
layout(location = 1) in vec4 a_cell;
layout(location = 2) in vec4 a_spot;
layout(location = 3) in vec4 a_look;

uniform mat4 u_view;
uniform vec2 u_slant;
uniform float u_way;
uniform float u_wind;

out vec3 v_place;
out vec2 v_spot;
flat out vec4 v_look;
flat out vec2 v_page;

void main() {
    vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec2 local = vec2(a_spot.x + corner.x * a_cell.z, a_spot.y - corner.y * a_cell.w);
    local *= vec2(a_place.w, abs(a_place.w));
    float bend = a_spot.w * max(local.y, 0.0);
    float along = (a_place.x + u_way) * 6.2831853 / 2048.0;
    float gust = sin(u_wind * 1.7 + along * 4.0 + a_place.z * 0.021);
    float quiver = sin(u_wind * 4.3 + along * 36.0) * 0.25;
    local.x += bend * (gust + quiver);

    vec3 upright = a_place.xyz + vec3(local.x, local.y / u_slant.x, 0.0);
    vec3 lying = a_place.xyz + vec3(local.x, 0.0, -local.y / u_slant.y);
    v_place = mix(upright, lying, step(0.5, a_look.w));
    v_spot = a_cell.xy + corner * a_cell.zw;
    v_page = vec2(a_spot.z, sign(a_place.w));
    v_look = a_look;
    gl_Position = u_view * vec4(v_place, 1.0);

    if (a_look.w < 0.0) {
        vec4 near = u_view * vec4(v_place.xy, v_place.z - a_look.w, 1.0);
        gl_Position.z = near.z / near.w * gl_Position.w;
    }

    if (a_look.w > 1.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
