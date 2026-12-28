in float v_bright;
in float v_far;
out vec4 color;

uniform vec2 u_span;

void main() {
    vec2 spot = gl_PointCoord * 2.0 - 1.0;
    vec2 met = unpack_reach(texture(u_reach, gl_FragCoord.xy / u_span).x);
    float near = step(v_far, met.x + 0.03);

    color = vec4(vec3(0.74, 0.86, 1.0) * v_bright * near * exp(-dot(spot, spot) * 3.0), 0.0);
}
