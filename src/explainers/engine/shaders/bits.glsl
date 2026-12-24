const uint plinth_bit = 1u << 24;
const uint bowl_bit = 1u << 25;
const uint glow_bit = 1u << 26;
const uint stir_bit = 1u << 27;
const uint prop_bits = 0xffffu;
const float glass_near = 0.2;
const float plinth_deep = 0.08;
const float plinth_tall = 0.5 * (glass_center.y - glass_radius + 0.10);
const float surge_parts = 4096.0;

int lowest_of(uint bits) {
    return int(floatBitsToUint(float(bits & (~bits + 1u))) >> 23u) - 127;
}

uint seen_in(uvec4 above, uvec4 below) {
    uint first = above.x | above.y | below.x | (below.y & ~stir_bit);

    return first | above.z | (above.w & ~glow_bit) | below.z | (below.w & prop_bits);
}

float surge_in(uvec4 below) {
    return float(below.w >> 16u) / surge_parts;
}
