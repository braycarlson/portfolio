uniform vec2 u_floor_edge;
uniform vec3 u_eye;

const float NO_FLOOR = 1e6;

float read_floor(vec3 way) {
    if (way.y > -0.0001) return NO_FLOOR;

    float far = -u_eye.y / way.y;
    float deep = u_eye.z + way.z * far;

    return deep > u_floor_edge.x && deep < u_floor_edge.y ? far : NO_FLOOR;
}

