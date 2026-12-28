uniform vec3 u_disc;
uniform sampler2D u_picture;
uniform vec2 u_quiet;

in vec2 v_spot;

out vec4 color;

const int TAPS = 14;

void main() {
    vec4 sum = texture(u_picture, v_spot);

    for (int i = 1; i <= TAPS; i += 1) {
        float turn = float(i) * 2.39996323;
        float away = sqrt(float(i) / float(TAPS));
        sum += texture(u_picture, v_spot + vec2(cos(turn), sin(turn)) * away * u_disc.x * u_disc.yz);
    }

    sum /= float(TAPS + 1);
    float grey = dot(sum.rgb, vec3(0.2126, 0.7152, 0.0722));
    color = vec4(mix(vec3(grey), sum.rgb, u_quiet.x) * u_quiet.y, sum.a);
}
