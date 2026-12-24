uniform highp sampler3D u_noise;

float swell(vec3 spot) {
    vec3 cell = floor(spot);
    vec3 part = spot - cell;

    return textureLod(u_noise, (cell + part * part * (3.0 - 2.0 * part) + 0.5) / 64.0, 0.0).x;
}
