uniform vec2 u_floor_edge;
uniform vec3 u_eye;

const float NO_FLOOR = 1e6;

float read_floor(vec3 way) {
    if (way.y > -0.0001) return NO_FLOOR;

    float far = -u_eye.y / way.y;
    float deep = u_eye.z + way.z * far;

    return deep > u_floor_edge.x && deep < u_floor_edge.y ? far : NO_FLOOR;
}

float read_mirror(vec3 look) {
    float glance = 1.0 - clamp(-look.y, 0.0, 1.0);
    float square = glance * glance;

    return 0.04 + 0.60 * square * square * glance;
}

