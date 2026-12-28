float lamp_past(vec3 spot, vec3 to, float source) {
    return through_walls(spot, to, source) * lamp_past_cube(spot, to, source);
}
