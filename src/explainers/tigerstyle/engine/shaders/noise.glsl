uvec3 scramble(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z;
    v.y += v.z * v.x;
    v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z;
    v.y += v.z * v.x;
    v.z += v.x * v.y;

    return v;
}

float slope(ivec3 cell, int cells, uint seed, vec3 path) {
    ivec3 wrapped = ((cell % cells) + cells) % cells;
    vec3 lean = vec3(scramble(uvec3(wrapped) + seed * 7919u)) / 2147483648.0 - 1.0;

    return dot(lean, path);
}

float noise(vec3 place, int cells, uint seed) {
    vec3 scaled = place * float(cells);
    ivec3 cell = ivec3(floor(scaled));
    vec3 f = fract(scaled);
    vec3 s = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec4 low = vec4(
        slope(cell, cells, seed, f),
        slope(cell + ivec3(1, 0, 0), cells, seed, f - vec3(1.0, 0.0, 0.0)),
        slope(cell + ivec3(0, 1, 0), cells, seed, f - vec3(0.0, 1.0, 0.0)),
        slope(cell + ivec3(1, 1, 0), cells, seed, f - vec3(1.0, 1.0, 0.0))
    );
    vec4 high = vec4(
        slope(cell + ivec3(0, 0, 1), cells, seed, f - vec3(0.0, 0.0, 1.0)),
        slope(cell + ivec3(1, 0, 1), cells, seed, f - vec3(1.0, 0.0, 1.0)),
        slope(cell + ivec3(0, 1, 1), cells, seed, f - vec3(0.0, 1.0, 1.0)),
        slope(cell + ivec3(1, 1, 1), cells, seed, f - vec3(1.0, 1.0, 1.0))
    );
    vec4 mixed = mix(low, high, s.z);
    vec2 row = mix(mixed.xz, mixed.yw, s.x);

    return mix(row.x, row.y, s.y);
}

float layer(vec3 place, int cells, uint seed, int octaves) {
    float total = 0.0;
    float weight = 0.55;

    for (int octave = 0; octave < octaves; octave += 1) {
        total += noise(place, cells << octave, seed + uint(octave)) * weight;
        weight *= 0.5;
    }

    return total;
}

