uniform float u_clock;
uniform float u_size;

out float v_bright;
out float v_far;

float pick(float seed) {
    return fract(sin(seed * 12.9898) * 43758.5453);
}

void main() {
    float index = float(gl_VertexID);
    float turn = 6.2831853 * pick(index + 0.1);
    float rise = pick(index + 0.2);
    float force = 0.8 + 9.0 * pick(index + 0.3) * pick(index + 0.4);
    vec3 way = vec3(cos(turn) * sqrt(1.0 - rise * rise), rise, sin(turn) * sqrt(1.0 - rise * rise));
    vec3 home = glass_center + vec3(way.x, -rise * 0.7, way.z) * glass_radius * 0.95;
    vec3 push = vec3(way.x * force + 0.9, rise * force * 0.95, way.z * force);
    vec3 spot = home + push * u_clock - vec3(0.0, 15.0 * u_clock * u_clock, 0.0);
    float flicker = pow(abs(sin(u_clock * (14.0 + 50.0 * pick(index + 0.5)) + index)), 5.0);

    v_bright = (0.12 + 1.3 * flicker) * step(0.0, spot.y) * (1.0 - smoothstep(0.55, 0.95, u_clock));
    v_far = distance(spot, u_eye);
    gl_Position = project(spot);
    gl_PointSize = u_size * mix(0.7, 1.7, pick(index + 0.6));
}
