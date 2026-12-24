void hit_cube(vec3 from, vec3 ray, inout Hit hit) {
    if (u_cube.w <= 0.0) return;

    float near;
    float far;
    vec3 normal;
    vec3 own = turned_back(from - u_cube.xyz, u_cube_turn);
    vec3 way = turned_back(ray, u_cube_turn);

    if (enter_box(own, way, vec3(u_cube.w), near, far, normal) && near > 0.0 && near < hit.far) {
        vec3 spot = own + way * near;

        hit = Hit(
            near,
            0,
            cube,
            spot,
            0.0,
            turned(soften_box(normal, spot, vec3(u_cube.w), 0.055), u_cube_turn)
        );
    }
}

float key_past_cube(vec3 spot, int kind) {
    if (kind == cube || kind == broken || u_cube.w <= 0.0) return 1.0;

    vec3 way = u_cube.xyz - spot;

    return 1.0
        - hides(
            vec2(dot(way, key_side), dot(way, key_rise)),
            dot(way, key_ray),
            u_cube.w * 1.18,
            key_half
        );
}

float crowd_past_cube(vec3 spot) {
    if (u_cube.w <= 0.0) return 1.0;

    return 1.0 - 0.5 * exp(-max(length(spot - u_cube.xyz) - u_cube.w, 0.0) * 2.4);
}
