flat out uvec4 v_above;
flat out uvec4 v_below;

uniform usampler2D u_above;
uniform usampler2D u_below;
uniform int u_kind;

bool is_wanted() {
    uint near = v_above.x | v_above.y | (v_below.z & prop_bits);
    uint seen = seen_in(v_above, v_below);

    switch (u_kind) {
        case kind_full:
            return seen != 0u;
        case kind_open:
            return seen == 0u;
        case kind_stirred:
            return seen == 0u && (v_below.y & stir_bit) != 0u;
        case kind_near:
            return near != 0u;
        case kind_bare:
            return near == 0u;
        case kind_mirrored:
            return (v_above.z | (v_above.w & ~glow_bit) | (v_below.z >> 16u)) != 0u;
        case kind_sunken:
            return (v_below.x | (v_below.y & ~stir_bit) | (v_below.w & prop_bits)) != 0u;
        case kind_glossy:
            return ((v_above.y & (plinth_bit - 1u)) | (v_below.z & prop_bits)) != 0u;
        default:
            return seen != 0u || surge_in(v_below) > 0.0;
    }
}

void main() {
    ivec2 grid = textureSize(u_above, 0);
    ivec2 tile = ivec2(gl_VertexID % grid.x, gl_VertexID / grid.x);
    v_above = texelFetch(u_above, tile, 0);
    v_below = texelFetch(u_below, tile, 0);

    vec2 place = is_wanted() ? (vec2(tile) + 0.5) / vec2(grid) * 2.0 - 1.0 : vec2(4.0);
    gl_PointSize = tile_size;
    gl_Position = vec4(place, 0.0, 1.0);
}
