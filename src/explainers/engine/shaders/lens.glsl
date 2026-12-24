uniform mat3 u_basis;
uniform vec3 u_eye;
uniform vec4 u_lens;

vec4 project(vec3 point) {
    vec3 seen = (point - u_eye) * u_basis;

    return vec4(seen.xy / u_lens.xy + u_lens.zw * seen.z, 0.0, seen.z);
}

vec3 ray_at(vec2 screen) {
    return normalize(u_basis * vec3((screen - u_lens.zw) * u_lens.xy, 1.0));
}
