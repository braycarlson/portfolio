void hit_props(vec3 from, vec3 ray, uint seen) {
    hit_walls(from, ray, seen);
    seen >>= uint(wall_total);

    if (seen == 0u) return;

    if (u_crack > 0.0) hit_pieces(from, ray, seen);
    else hit_cube(from, ray);
}

float key_past(vec3 spot, int kind) {
    return key_past_walls(spot) * key_past_cube(spot, kind);
}

float crowd_past(vec3 spot) {
    return crowd_past_walls(spot) * crowd_past_cube(spot);
}

bool prop_bounce() {
    return u_crack <= 0.0;
}
