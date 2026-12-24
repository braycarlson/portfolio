uniform vec3 u_back;
uniform vec3 u_front;

centroid in float v_lamp;
centroid in float v_thick;
out vec4 o_light;

void main() {
    float thick = 1.0 - exp(-clamp(v_thick, 0.0, 9.0) * 0.30);
    o_light = vec4((u_back * clamp(v_lamp, 0.0, 2.0) + u_front) * thick, thick * 0.10);
}
