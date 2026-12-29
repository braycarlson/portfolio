flat in int v_rough;
out vec4 color;

const vec3 ink = vec3(5.0, 8.0, 12.0) / 255.0;
const mat2 golden = mat2(-0.737369, 0.675490, -0.675490, -0.737369);

const mat3 film_in = mat3(
    0.842479,
    0.042328,
    0.042376,
    0.078434,
    0.878469,
    0.078434,
    0.079224,
    0.079166,
    0.879143
);

const mat3 film_out = mat3(
    1.196879,
    -0.052897,
    -0.052972,
    -0.098021,
    1.151903,
    -0.098043,
    -0.099030,
    -0.098961,
    1.151074
);

uniform sampler2D u_bloom;
uniform float u_density;
uniform float u_fade;
uniform float u_own;
uniform sampler2D u_picture;
uniform vec2 u_pixel;
uniform float u_time;
uniform float u_widest;

vec3 film(vec3 light) {
    vec3 stops = clamp((log2(max(film_in * light, 1.0e-6)) + 12.47393) / 16.5, 0.0, 1.0);
    vec3 square = stops * stops;
    vec3 fourth = square * square;

    vec3 curve = 15.5 * fourth * square
        - 40.14 * fourth * stops
        + 31.96 * fourth
        - 6.868 * square * stops
        + 0.4298 * square
        + 0.1191 * stops
        - 0.00232;

    curve = pow(max(curve, 0.0), vec3(1.30));
    curve = mix(vec3(dot(curve, vec3(0.2126, 0.7152, 0.0722))), curve, 1.22);

    return clamp(film_out * curve, 0.0, 1.0);
}

vec3 focused(vec2 place) {
    vec4 middle = textureLod(u_picture, place, 0.0);
    vec3 steep = fwidth(middle.rgb);
    vec2 pixel = 0.5 * u_pixel;
    float spread = abs(middle.a) * u_widest;
    int taps = int(clamp(spread * spread * 1.1 + 5.0, 6.0, 28.0));
    vec3 total = middle.rgb;
    vec3 rough = vec3(0.0);
    float weight = 1.0;
    vec2 way = vec2(1.0, 0.0);

    if (spread < 0.3 * u_density) return total;
    if (v_rough == 0 && all(lessThan(steep, 1.0e-4 + 0.007 * middle.rgb))) return total;

    for (int index = taps; index > 0; index -= 1) {
        float away = sqrt(float(index) / float(taps)) * spread;
        vec4 tap = textureLod(u_picture, place + way * away * pixel, 0.0);
        float edge = 0.75 * u_density;
        float share = smoothstep(away - edge, away + edge, abs(tap.a) * u_widest + 0.5 * u_density);
        total += min(tap.rgb, vec3(12.0)) * share;
        weight += share;
        way = golden * way;
        rough = max(rough, abs(tap.rgb - middle.rgb) - 0.02 * middle.rgb);

        if (index == taps - 4 && max(max(rough.r, rough.g), rough.b) < 0.0003) break;
    }

    return total / weight;
}

float speck(vec2 cell) {
    vec3 mixed = fract(vec3(cell.xyx) * 0.1031);
    mixed += dot(mixed, mixed.yzx + 33.33);

    return fract((mixed.x + mixed.y) * mixed.z);
}

void main() {
    vec2 place = 0.5 * gl_FragCoord.xy * u_pixel;
    vec2 beside = (gl_FragCoord.xy * u_pixel - 1.0) * vec2(0.60, 0.66);
    vec2 cell = floor(gl_FragCoord.xy) + floor(fract(u_time * 7.0) * 61.0) * 17.0;
    vec3 light = focused(place) * u_own + textureLod(u_bloom, place, 0.0).rgb * 0.045;
    vec3 shown = film(light * (1.0 - 0.45 * smoothstep(0.25, 1.1, dot(beside, beside))) * 1.5);
    shown += (speck(cell) + speck(cell + 31.7) - 1.0) * 0.00575 * u_density;

    if (u_fade < 1.0) shown = mix(ink, shown, u_fade);

    color = vec4(shown, 1.0);
}
