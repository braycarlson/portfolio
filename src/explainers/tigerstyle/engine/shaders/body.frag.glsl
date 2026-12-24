in float v_below;
out vec4 o_light;

void main() {
    if (v_below > 0.0) discard;

    o_light = vec4(0.0, 0.0, 0.0, 1.0);
}
