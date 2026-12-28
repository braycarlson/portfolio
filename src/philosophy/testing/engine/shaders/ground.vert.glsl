uniform mat4 u_view;
uniform vec4 u_field;

out vec3 v_place;

void main() {
    vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    v_place = vec3(mix(u_field.x, u_field.z, corner.x), 0.0, mix(u_field.y, u_field.w, corner.y));
    gl_Position = u_view * vec4(v_place, 1.0);
}
