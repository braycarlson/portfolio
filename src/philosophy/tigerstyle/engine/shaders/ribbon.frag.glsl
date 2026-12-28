in float v_lamp;
in float v_thick;
out vec4 o_light;

void main() {
    float thick = 1.0 - exp(-clamp(v_thick, 0.0, 9.0) * 0.30);
    o_light = vec4(clamp(v_lamp, 0.0, 2.0) * thick, thick, 0.0, thick * SMOKE_VEIL);
}
