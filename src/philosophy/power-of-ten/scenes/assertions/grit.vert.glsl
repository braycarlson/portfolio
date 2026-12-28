uniform float u_clock;
uniform vec3 u_from;
uniform float u_size;

out float v_bright;
out float v_far;

float pick(float seed) {
    return fract(sin(seed * 12.9898) * 43758.5453);
}

void main() {
    float index = float(gl_VertexID);
    vec2 side = vec2((gl_VertexID & 1) == 0 ? 1.0 : -1.0, (gl_VertexID & 2) == 0 ? 1.0 : -1.0);
    float force = pick(index + 0.3) * pick(index + 0.4);

    vec3 home = u_from
        + vec3(cube_half - 0.05, side * (0.56 + 0.30 * vec2(pick(index + 0.1), pick(index + 0.2))));

    vec3 push = vec3(
        -0.4 - 5.0 * force,
        side.x * (0.2 + 2.6 * force) + 1.2 * pick(index + 0.7),
        side.y * (0.3 + 4.2 * force)
    );

    vec3 spot = home + push * u_clock - vec3(0.0, 15.0 * u_clock * u_clock, 0.0);

    v_bright = (0.05 + 0.30 * pick(index + 0.5) * pick(index + 0.9))
        * step(0.0, spot.y)
        * smoothstep(0.0, 0.01, u_clock)
        * (1.0 - smoothstep(0.35, 0.60, u_clock));

    v_far = distance(spot, u_eye);
    gl_Position = project(spot);
    gl_PointSize = u_size * mix(0.5, 1.7, pick(index + 0.6) * pick(index + 0.8) * pick(index + 1.1));
}
