out vec2 v_spot;

void main() {
    v_spot = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    gl_Position = vec4(v_spot * 2.0 - 1.0, 0.0, 1.0);
}
