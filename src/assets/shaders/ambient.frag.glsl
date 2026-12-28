precision highp float;
varying vec2 v_uv;
uniform float u_time;
uniform vec2 u_res;

float hash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

void main() {
    vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
    float aspect = u_res.x / u_res.y;
    vec3 col = vec3(0.065, 0.065, 0.072);

    float t = u_time * 0.001;

    float t1 = t * 6.283185 / 22.0;
    vec2 c1 = vec2(0.65 + sin(t1) * 0.05, 0.7 + cos(t1) * 0.04);
    float d1 = length((uv - c1) * vec2(aspect, 1.0));
    col += vec3(0.2, 0.14, 0.3) * (1.0 - smoothstep(0.0, 0.85, d1)) * 0.14;

    float t2 = t * 6.283185 / 28.0;
    vec2 c2 = vec2(0.25 + sin(t2) * 0.04, 0.2 + cos(t2) * 0.03);
    float d2 = length((uv - c2) * vec2(aspect, 1.0));
    col += vec3(0.14, 0.13, 0.25) * (1.0 - smoothstep(0.0, 0.6, d2)) * 0.1;

    float t3 = t * 6.283185 / 18.0;
    vec2 c3 = vec2(0.5 + sin(t3) * 0.03, 0.45 + cos(t3) * 0.03);
    float d3 = length((uv - c3) * vec2(aspect, 1.0));
    col += vec3(0.16, 0.13, 0.2) * (1.0 - smoothstep(0.0, 0.45, d3)) * 0.07;

    float n = (
        hash(gl_FragCoord.xy)
        + hash(gl_FragCoord.xy * 1.7)
        - 1.0
    ) / 255.0;
    col += n;

    gl_FragColor = vec4(col, 1.0);
}
