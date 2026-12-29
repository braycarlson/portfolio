uniform highp sampler3D u_noise;

float swell(vec3 spot) {
    return textureLod(u_noise, (spot + 0.5) / 64.0, 0.0).x;
}
