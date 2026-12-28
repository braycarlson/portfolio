layout(location = 0) in vec4 a_beam;
layout(location = 1) in vec4 a_shape;

uniform mat4 u_view;
uniform vec3 u_sun;

out vec2 v_corner;
flat out vec4 v_shape;

void main() {
    v_corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    v_shape = a_shape;
    vec3 along = u_sun / u_sun.y * a_shape.x * v_corner.y;
    vec3 place = a_beam.xyz + along + vec3((v_corner.x - 0.5) * a_beam.w * mix(1.25, 0.8, v_corner.y), 0.0, 0.0);
    gl_Position = u_view * vec4(place, 1.0);
}
