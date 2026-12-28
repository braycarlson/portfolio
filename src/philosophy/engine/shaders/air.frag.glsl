in vec2 v_screen;
out vec4 color;

uniform sampler2D u_light;

void main() {
    ivec2 here = ivec2(gl_FragCoord.xy);
    vec4 light = texelFetch(u_light, here, 0);
    vec2 met = unpack_reach(texelFetch(u_reach, here, 0).x);

    color = vec4(light.rgb + haze_at(v_screen, met.x), light.a);
}
