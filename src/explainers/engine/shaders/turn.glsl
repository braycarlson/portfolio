vec3 turned(vec3 spot, vec4 turn) {
    return spot + 2.0 * cross(turn.xyz, cross(turn.xyz, spot) + turn.w * spot);
}

vec3 turned_back(vec3 spot, vec4 turn) {
    return turned(spot, vec4(-turn.xyz, turn.w));
}
