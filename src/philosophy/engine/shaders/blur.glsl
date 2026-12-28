uniform vec3 u_focus;
uniform float u_widest;

float blur_at(vec3 spot, vec3 glass) {
    float focus = max(dot(u_focus - u_eye, vec3(u_basis[2])), 1.0);
    vec3 seen = u_glass > 0.0 && dot(glass, vec3(1.0)) > 0.05 ? glass_center : spot;
    float depth = dot(seen - u_eye, vec3(u_basis[2]));
    float blur = clamp((depth - focus) / max(depth, 1.0) * 1.7, -1.0, 1.0);

    if (u_glass > 0.0) return blur;

    vec3 way = glass_center - u_eye;
    vec3 ray = normalize(spot - u_eye);
    float far = dot(way, vec3(u_basis[2]));
    float near = clamp((far - focus) / max(far, 1.0) * 1.7, -1.0, 1.0);

    return depth < far
        ? blur
        : mix(min(blur, near), blur, smoothstep(2.0, 3.4, length(way - ray * dot(way, ray))));
}
