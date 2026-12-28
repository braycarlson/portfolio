layout(location = 0) in vec4 a_ends;
layout(location = 1) in vec4 a_tint;
layout(location = 2) in vec4 a_manner;
layout(location = 3) in vec3 a_dashes;

uniform mat4 u_view;

out vec2 v_spot;
flat out vec3 v_dashes;
flat out float v_long;
flat out vec4 v_manner;
flat out vec4 v_tint;

void main() {
    vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    vec2 way = a_ends.zw - a_ends.xy;
    float wide = a_manner.x;
    v_long = max(length(way), 0.001);
    v_dashes = a_dashes;
    v_manner = a_manner;
    v_tint = a_tint;
    v_spot.x = mix(-wide * a_manner.z, v_long + wide * a_manner.w, corner.x);
    v_spot.y = mix(-wide, wide, corner.y);
    vec2 along = way / v_long;
    vec2 place = a_ends.xy + along * v_spot.x + vec2(-along.y, along.x) * v_spot.y;
    gl_Position = u_view * vec4(place.x, a_manner.y, place.y, 1.0);
}
