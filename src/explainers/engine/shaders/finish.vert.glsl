flat out int v_rough;

uniform usampler2D u_above;
uniform usampler2D u_below;
uniform int u_broken;

void main() {
    ivec2 grid = textureSize(u_above, 0);
    ivec2 tile = ivec2(gl_VertexID % grid.x, gl_VertexID / grid.x);
    uint seen = uint(u_broken);

    for (int index = 0; index < 9; index += 1) {
        ivec2 beside = clamp(tile + ivec2(index % 3, index / 3) - 1, ivec2(0), grid - 1);
        seen |= seen_in(texelFetch(u_above, beside, 0), texelFetch(u_below, beside, 0));
    }

    v_rough = seen == 0u ? 0 : 1;
    gl_PointSize = tile_size;
    gl_Position = vec4((vec2(tile) + 0.5) / vec2(grid) * 2.0 - 1.0, 0.0, 1.0);
}
