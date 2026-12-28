uniform float u_blades;
uniform float u_fan;
uniform float u_rim;
uniform vec4 u_cone;

in vec2 v_spot;
out vec4 o_light;

void main() {
    vec2 apart = (v_spot * 2.0 - 1.0) * u_rim;
    float reach = length(apart);
    float aimed = smoothstep(u_cone.x, u_cone.y, inversesqrt(1.0 + reach * reach));
    float blade = sin(atan(apart.y, apart.x) * 5.0 - u_fan + reach * 2.2);
    float open = smoothstep(-0.55, 0.45, blade) * smoothstep(0.02, 0.09, reach);
    o_light = vec4(aimed * mix(1.0 - 0.68 * u_blades, 1.0, open));
}
