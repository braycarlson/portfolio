flat out vec2 v_crest;

uniform sampler2D u_crest_all;

void main() {
    ivec2 size = textureSize(u_crest_all, 0);
    v_crest = vec2(0.0);

    for (int row = 0; row < size.y; row += 1) {
        for (int column = 0; column < size.x; column += 1) {
            v_crest = max(v_crest, texelFetch(u_crest_all, ivec2(column, row), 0).xy);
        }
    }

    gl_Position = vec4(
        gl_VertexID == 1 ? 3.0 : -1.0,
        gl_VertexID == 2 ? 3.0 : -1.0,
        0.0,
        1.0
    );
}
