in vec2 v_screen;
out vec4 color;

uniform sampler2D u_extra;

void main() {
    color = vec4(haze_at(v_screen, texelFetch(u_extra, ivec2(gl_FragCoord.xy), 0).x), 0.0);
}
