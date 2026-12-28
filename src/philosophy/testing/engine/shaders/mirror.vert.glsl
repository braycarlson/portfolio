layout(location = 0) in vec4 a_place;
layout(location = 1) in vec4 a_cell;
layout(location = 2) in vec4 a_spot;
layout(location = 3) in vec4 a_look;

uniform mat4 u_view;
uniform vec2 u_slant;
uniform vec4 u_water_look;

out vec3 v_place;
out vec2 v_spot;
flat out vec4 v_cell;
flat out float v_glow;
flat out float v_page;

void main() {
    vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec2 local = vec2(a_spot.x + corner.x * a_cell.z, a_spot.y - corner.y * a_cell.w);
    local *= vec2(a_place.w, abs(a_place.w));
    float high = a_place.y + local.y / u_slant.x;
    v_place = vec3(a_place.x + local.x, -2.0 * u_water_look.w - high, a_place.z);
    v_spot = a_cell.xy + corner * a_cell.zw;
    v_cell = a_cell;
    v_glow = a_look.x;
    v_page = a_spot.z;
    gl_Position = u_view * vec4(v_place, 1.0);

    if (a_look.w < 0.0 || abs(a_look.w - 1.0) < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
