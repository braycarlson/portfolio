uniform sampler2D u_picture;

out vec4 o_value;

void main() {
    ivec2 last = textureSize(u_picture, 0) - 1;
    ivec2 here = ivec2(gl_FragCoord.xy);
    vec4 total = vec4(0.0);

    for (int row = -1; row < 2; row += 1) {
        for (int column = -1; column < 2; column += 1) {
            total += texelFetch(u_picture, clamp(here + ivec2(column, row), ivec2(0), last), 0);
        }
    }

    o_value = total / 9.0;
}
