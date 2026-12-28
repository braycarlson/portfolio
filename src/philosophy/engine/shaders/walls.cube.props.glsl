void hit_props(vec3 from, vec3 ray, uint seen, inout Hit hit) {
    hit_walls(from, ray, seen, hit);

    if (seen >> uint(wall_total) != 0u) hit_cube(from, ray, hit);
}

float key_past(vec3 spot, int kind) {
    return key_past_walls(spot) * key_past_cube(spot, kind);
}

float crowd_past(vec3 spot) {
    return crowd_past_walls(spot) * crowd_past_cube(spot);
}
