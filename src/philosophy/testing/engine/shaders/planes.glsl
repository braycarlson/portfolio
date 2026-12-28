uniform vec2 u_planes;

float measure(float deep) {
    float far = deep * 2.0 - 1.0;

    return 2.0 * u_planes.x * u_planes.y / (u_planes.y + u_planes.x - far * (u_planes.y - u_planes.x));
}
