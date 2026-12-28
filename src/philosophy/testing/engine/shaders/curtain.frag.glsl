const int BLUR_TAPS = 4;
const float BLUR_LEVEL = 5.0;
const float BLUR_ROW = 14.0;
const float SKY_FADES = 70.0;

uniform sampler2D u_curtain;
uniform vec4 u_far;
uniform vec4 u_hang;
uniform float u_open;

in vec3 v_place;
in vec2 v_spot;

out vec4 color;

vec3 show_sky(vec2 size) {
    vec3 sum = vec3(0.0);

    for (int tap = 0; tap < BLUR_TAPS; tap += 1) {
        vec2 spot = vec2(v_spot.x / size.x + float(tap) / float(BLUR_TAPS), BLUR_ROW / size.y);
        sum += textureLod(u_curtain, spot, BLUR_LEVEL).rgb;
    }

    return sum / float(BLUR_TAPS);
}

void main() {
    vec2 size = u_hang.xy;
    vec2 spot = vec2(v_spot.x, max(v_spot.y, 0.5));
    vec3 seen = textureGrad(u_curtain, sharpen(spot) / size, dFdx(v_spot) / size, dFdy(v_spot) / size).rgb;
    float above = smoothstep(0.0, SKY_FADES, -v_spot.y) * u_open;
    vec3 sky = above > 0.0 ? mix(seen, show_sky(size), above) : seen;
    color = vec4(haze(sky * u_far.rgb, v_place), 1.0);
}
