float lamp_past(vec3 spot, vec3 to, float source) {
    return through_walls(spot, to, source) * lamp_past_cube(spot, to, source);
}

float through_hole(vec3 from, vec3 to, int index, float source) {
    vec4 place = u_wall_places[index];
    float hole = u_wall_sizes[index].w;
    float share = (place.x - from.x) / (to.x - from.x);

    if (share <= 0.0 || share >= 1.0) return 1.0;

    vec2 spot = mix(from.yz, to.yz, share) - vec2(glass_center.y - place.z, 0.0);
    float soft = max(source * share, 0.006);

    return 1.0 - smoothstep(hole - soft, hole + soft, length(spot));
}

float beam_at(vec3 spot) {
    int index = spot.x > u_wall_places[0].x ? 1 : 0;
    vec4 place = u_wall_places[index];
    float up = 1.0 - smoothstep(0.0, 2.4, place.z);

    if (up <= 0.0 || spot.x > place.x) return 0.0;

    float open = through_hole(spot, glass_center, index, 0.36)
        * through_walls(spot, glass_center, 0.36);

    open *= past_balls(spot, glass_center, 0.36) * past_cube(spot, glass_center, 0.36);

    return up * open * exp((spot.x - place.x) * 0.17);
}

bool beam_span(vec3 from, vec3 ray, float limit, out float near, out float far) {
    vec2 sunk = vec2(u_wall_places[0].z, u_wall_places[1].z);
    vec3 inverse = 1.0 / ray;
    vec3 low = (vec3(-15.0, 0.0, -2.0) - from) * inverse;

    vec3 high = (vec3(sunk.y < 2.4 ? u_wall_places[1].x : u_wall_places[0].x, 4.1, 2.0) - from)
        * inverse;

    vec3 first = min(low, high);
    vec3 last = max(low, high);
    near = max(max(max(first.x, first.y), first.z), 0.0);
    far = min(min(min(last.x, last.y), last.z), limit);

    return near < far && u_lamp > 0.0 && min(sunk.x, sunk.y) < 2.4;
}
