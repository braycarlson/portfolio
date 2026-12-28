const int CORNERS = 8;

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

vec3 read_lean(ivec3 cell, int cells, uint seed) {
    ivec3 wrapped = cell - cells * ivec3(greaterThanEqual(cell, ivec3(cells)));

    return vec3(scramble(uvec3(wrapped) + seed * 7919u)) / 2147483648.0 - 1.0;
}

vec4 noise(vec3 place, int cells, uint seed) {
    vec3 scaled = place * float(cells);
    ivec3 cell = ivec3(scaled);
    vec3 path = fract(scaled);
    vec3 eased = path * path * path * (path * (path * 6.0 - 15.0) + 10.0);
    vec3 steep = path * path * (path * (path - 2.0) + 1.0) * 30.0;
    vec4 total = vec4(0.0);

    for (int corner = 0; corner < CORNERS; corner += 1) {
        ivec3 side = ivec3(corner, corner >> 1, corner >> 2) & 1;
        vec3 far = vec3(side);
        vec3 lean = read_lean(cell + side, cells, seed);
        vec3 share = mix(1.0 - eased, eased, far);
        vec3 rise = mix(-steep, steep, far) * share.yzx * share.zxy;
        float high = dot(lean, path - far);
        float part = share.x * share.y * share.z;
        total += vec4(lean * part + rise * high, high * part);
    }

    return total * vec4(vec3(cells), 1.0);
}

float layer(vec3 place, int cells, uint seed, int octaves) {
    float total = 0.0;
    float weight = 0.55;

    for (int octave = 0; octave < octaves; octave += 1) {
        total += noise(place, cells << octave, seed + uint(octave)).w * weight;
        weight *= 0.5;
    }

    return total;
}

