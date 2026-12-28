layout(location = 0) in vec4 a_contact;

uniform mat4 u_view;

out vec2 v_corner;
flat out float v_share;

void main() {
    v_corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
    v_share = a_contact.w;
    vec3 place = vec3(a_contact.x + v_corner.x * a_contact.z, 0.0, a_contact.y + v_corner.y * a_contact.z * 1.45);
    gl_Position = u_view * vec4(place, 1.0);
}
