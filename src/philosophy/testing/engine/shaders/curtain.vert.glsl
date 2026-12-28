uniform mat4 u_view;
uniform vec4 u_far;
uniform vec4 u_field;
uniform vec4 u_hang;
uniform vec2 u_slant;
uniform float u_way;

out vec3 v_place;
out vec2 v_spot;

void main() {
    vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    float x = mix(u_field.x, u_field.z, corner.x);
    float y = corner.y * u_hang.y * u_hang.w * 1.7;
    v_place = vec3(x, y / u_slant.x, u_hang.z);
    v_spot = vec2((x + u_way) / u_hang.w + u_hang.x * 0.5, u_hang.y - u_far.w - y / u_hang.w);
    gl_Position = u_view * vec4(v_place, 1.0);
}
