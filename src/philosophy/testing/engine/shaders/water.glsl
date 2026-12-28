uniform float u_ground_slant;
uniform vec4 u_water;
uniform vec4 u_water_look;

float find_water(vec2 spot) {
    float along = (spot.x + u_way) * 6.2831853 / 2048.0;
    float wave = sin(along * 9.0) * 0.5 + sin(along * 23.0 + 1.3) * 0.32 + sin(along * 61.0) * 0.18;
    float bay = wave * u_water_look.y;
    float back = u_water.x - spot.y + bay;
    float front = spot.y - u_water.y + bay;
    float canal = (u_water.w - abs(spot.x - u_water.z)) / u_ground_slant;

    return max(max(back, front), canal);
}

float draw_lot(vec2 cell) {
    return fract(52.9829189 * fract(dot(cell, vec2(0.06711056, 0.00583715)) + cell.y * 0.137));
}

float ripple(float row) {
    float slow = sin(row * 0.83 + u_time * 1.4) + sin(row * 0.31 - u_time * 0.8);

    return floor(slow * 1.1 + 0.5);
}

vec3 sink(vec3 place) {
    return u_eye + (place - u_eye) * (1.0 + u_water_look.w / u_eye.y);
}
