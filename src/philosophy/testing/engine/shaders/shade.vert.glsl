layout(location = 0) in vec4 a_place;
layout(location = 1) in vec4 a_cell;
layout(location = 2) in vec4 a_spot;
layout(location = 3) in vec4 a_look;

uniform mat4 u_view;
uniform vec2 u_slant;
uniform vec4 u_from;

const float LOW = 15.0;

out vec2 v_spot;
flat out float v_page;
out float v_share;

void main() {
    vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    float top = a_spot.y;
    float tall = a_cell.w;
    float high = u_from.w > 0.5 ? max(u_from.y * u_slant.x * 0.86, 1.0) : 1e6;
    float limit = u_from.w < -0.5 ? LOW : high;
    float cut = clamp((top - limit) / tall, 0.0, 0.98);
    corner.y = mix(cut, 1.0, corner.y);

    vec2 local = vec2(a_spot.x + corner.x * a_cell.z, top - corner.y * tall);
    local *= vec2(a_place.w, abs(a_place.w));
    local.y = max(local.y, 0.0);
    vec2 way = u_from.w > 0.5 ? a_place.xz - u_from.xz : -u_from.xz;
    vec2 across = normalize(vec2(-way.y, way.x) + vec2(1e-3, 0.0));
    across *= across.x < 0.0 ? -1.0 : 1.0;
    across = normalize(mix(vec2(1.0, 0.0), across, 0.45));
    vec3 place = vec3(a_place.x + across.x * local.x, a_place.y + local.y / u_slant.x, a_place.z + across.y * local.x);
    vec4 fallen = u_from.w > 0.5
        ? vec4(u_from.y * place - place.y * u_from.xyz, u_from.y - place.y)
        : vec4(place - u_from.xyz * (place.y / u_from.y), 1.0);

    fallen.y = 0.0;
    v_spot = a_cell.xy + corner * a_cell.zw;
    v_page = a_spot.z;
    float fade = u_from.w < -0.5
        ? 1.0 - smoothstep(0.0, LOW, local.y + a_place.y)
        : 1.0 - smoothstep(0.0, 260.0, local.y) * 0.55;
    v_share = a_look.z * fade;
    gl_Position = u_view * fallen;

    if (a_look.z < 0.01 || a_look.w > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
