in float v_bright;
in float v_far;
out vec4 color;

uniform float u_clock;
uniform sampler2D u_extra;
uniform vec2 u_span;

void main() {
    vec2 spot = gl_PointCoord * 2.0 - 1.0;
    float near = step(v_far, texture(u_extra, gl_FragCoord.xy / u_span).x + 0.03);
    vec3 tint = mix(vec3(1.0, 0.80, 0.55), vec3(0.70, 0.84, 1.0), smoothstep(0.05, 0.35, u_clock));

    color = vec4(tint * v_bright * near * exp(-dot(spot, spot) * 3.5), 0.0);
}
