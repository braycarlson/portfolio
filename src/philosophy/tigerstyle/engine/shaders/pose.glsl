uniform float u_flip;
uniform mat4 u_view;
uniform sampler2D u_bones;

mat3x4 read_pose(uvec4 bones, vec4 weights) {
    mat3x4 total = mat3x4(0.0);

    for (int index = 0; index < 4; index += 1) {
        if (weights[index] <= 0.001) continue;

        int first = int(bones[index]) * 3;

        total += weights[index] * mat3x4(
            texelFetch(u_bones, ivec2(first, 0), 0),
            texelFetch(u_bones, ivec2(first + 1, 0), 0),
            texelFetch(u_bones, ivec2(first + 2, 0), 0)
        );
    }

    return total;
}

vec4 project(vec3 place) {
    vec4 seen = u_view * vec4(place.x, place.y * u_flip, place.z, 1.0);

    if (u_flip < 0.0) seen.z = place.y - seen.w;

    return seen;
}
