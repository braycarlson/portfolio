void hit_props(vec3 from, vec3 ray, uint seen) {
    hit_walls(from, ray, seen);
}

float key_past(vec3 spot, int kind) {
    return key_past_walls(spot);
}

float crowd_past(vec3 spot) {
    return crowd_past_walls(spot);
}
