layout(location = 0) in vec4 a_halo;
layout(location = 1) in vec4 a_tint;

uniform mat4 u_view;

out vec2 v_corner;
out vec3 v_place;
flat out vec4 v_tint;

void main() {
    v_corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
    v_tint = a_tint;
    v_place = a_halo.xyz + vec3(v_corner * a_halo.w, 0.0);
    gl_Position = u_view * vec4(v_place, 1.0);
}
