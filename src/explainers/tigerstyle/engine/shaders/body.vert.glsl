layout(location = 0) in vec3 a_place;
layout(location = 1) in vec3 a_facing;
layout(location = 2) in uvec4 a_bone;
layout(location = 3) in vec4 a_weight;

uniform float u_shrink;

out float v_below;

void main() {
    mat3x4 pose = read_pose(a_bone, a_weight);
    vec3 place = vec4(a_place - a_facing * u_shrink, 1.0) * pose;
    v_below = u_flip < 0.0 ? -place.y : -1.0;
    gl_Position = project(place);
}
