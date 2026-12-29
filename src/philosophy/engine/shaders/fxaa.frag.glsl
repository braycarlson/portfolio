out vec4 color;

const float edge_blur = 0.15;
const float edge_least = 0.03;
const float edge_share = 0.125;
const float lean_least = 1.0 / 128.0;
const float lean_share = 0.03125;
const float span_most = 6.0;

uniform sampler2D u_light;
uniform vec2 u_pixel;

float tone_seen(vec2 place) {
    return tone_at(textureLod(u_light, place, 0.0).rgb);
}

vec3 toned_pair(vec2 place, vec2 aside) {
    vec3 one = textureLod(u_light, place - aside, 0.0).rgb;
    vec3 other = textureLod(u_light, place + aside, 0.0).rgb;

    return 0.5 * (one / (one + tone_sharp) + other / (other + tone_sharp));
}

void main() {
    vec2 pixel = 0.5 * u_pixel;
    vec2 place = gl_FragCoord.xy * pixel;
    vec4 middle = textureLod(u_light, place, 0.0);
    float tone = tone_at(middle.rgb);

    vec4 corners = vec4(
        tone_seen(place + pixel * vec2(-0.5, -0.5)),
        tone_seen(place + pixel * vec2(0.5, -0.5)),
        tone_seen(place + pixel * vec2(-0.5, 0.5)),
        tone_seen(place + pixel * vec2(0.5, 0.5))
    );

    float least = min(tone, min(min(corners.x, corners.y), min(corners.z, corners.w)));
    float most = max(tone, max(max(corners.x, corners.y), max(corners.z, corners.w)));

    if (most - least < max(edge_least, edge_share * most) + edge_blur * abs(middle.a)) discard;

    vec2 way = vec2(
        corners.x + corners.y - corners.z - corners.w,
        corners.y + corners.w - corners.x - corners.z
    );

    float lean = max(dot(corners, vec4(lean_share)), lean_least);
    way = clamp(way / (min(abs(way.x), abs(way.y)) + lean), -span_most, span_most) * pixel;

    vec3 near = toned_pair(place, way / 6.0);
    vec3 wide = 0.5 * (near + toned_pair(place, way / 2.0));
    float bright = tone_at(wide * tone_sharp / (1.0 - wide));
    vec3 chosen = bright < least || bright > most ? near : wide;

    color = vec4(chosen * tone_sharp / (1.0 - chosen) - middle.rgb, 0.0);
}
