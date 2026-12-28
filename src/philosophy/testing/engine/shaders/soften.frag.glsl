uniform sampler2D u_picture;
uniform vec3 u_disc;

in vec2 v_spot;

out vec4 color;

const int TAPS = 16;

void main() {
    vec4 middle = texture(u_picture, v_spot);
    vec2 pixel = u_disc.yz;
    float reach = u_disc.x * max(middle.a, 0.12);
    vec4 sum = vec4(middle.rgb, 1.0);

    for (int i = 1; i <= TAPS; i += 1) {
        float turn = float(i) * 2.39996323;
        float away = sqrt(float(i) / float(TAPS));
        vec2 off = vec2(cos(turn), sin(turn)) * away * reach;
        vec4 seen = texture(u_picture, v_spot + off * pixel);
        float near = smoothstep(0.0, 1.0, seen.a * u_disc.x - away * reach + 1.0);
        sum += vec4(seen.rgb * near, near);
    }

    color = vec4(sum.rgb / sum.a, middle.a);
}
