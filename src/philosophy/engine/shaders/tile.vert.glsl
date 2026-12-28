flat out uvec4 v_above;
flat out uvec4 v_below;

uniform usampler2D u_above;
uniform usampler2D u_below;
uniform int u_kind;

const int kind_full = 0;
const int kind_open = 1;
const int kind_stirred = 2;

void main() {
    ivec2 grid = textureSize(u_above, 0);
    ivec2 tile = ivec2(gl_VertexID % grid.x, gl_VertexID / grid.x);
    v_above = texelFetch(u_above, tile, 0);
    v_below = texelFetch(u_below, tile, 0);

    uint seen = seen_in(v_above, v_below);
    bool stirred = (v_below.y & stir_bit) != 0u;
    bool wanted = u_kind == kind_full ? seen != 0u : seen == 0u && (stirred || u_kind == kind_open);
    vec2 place = wanted ? (vec2(tile) + 0.5) / vec2(grid) * 2.0 - 1.0 : vec2(4.0);
    gl_PointSize = tile_size;
    gl_Position = vec4(place, 0.0, 1.0);
}
