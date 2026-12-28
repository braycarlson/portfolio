uniform sampler2DArray u_colors;
uniform vec4 u_channel;

in vec2 v_spot;
flat in float v_page;
in float v_share;

out vec4 color;

void main() {
    float cover = texture(u_colors, vec3(v_spot / PAGE, v_page)).a;

    if (cover < 0.3) discard;

    color = u_channel * v_share;
}
