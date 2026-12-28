uniform vec4 u_lens;

float blurred(float far) {
    float off = far - u_lens.x;

    return off > 0.0
        ? smoothstep(u_lens.y, u_lens.y + u_lens.z, off)
        : smoothstep(u_lens.y, u_lens.y + u_lens.w, -off);
}
