uniform float u_floor;
uniform float u_least;
uniform float u_split;
uniform float u_time;
uniform highp sampler3D u_mist;
uniform int u_first;
uniform vec3 u_ahead;
uniform vec3 u_right;
uniform vec3 u_up;
uniform vec4 u_lens;

in vec2 v_spot;
out vec4 o_light;

const float FAR = 92.0;
const float NEAR = 14.0;
const int STEPS = 80;

float read_mist(vec3 place) {
    vec3 at = place * vec3(0.024, 0.052, 0.024) + vec3(u_time * 0.0042, -u_time * 0.0050, u_time * 0.0020);
    vec3 pull = texture(u_mist, at * 0.8 + vec3(0.31, u_time * 0.0040, 0.73)).gba - 0.5;
    at += pull * vec3(0.50, 0.32, 0.50);
    float broad = texture(u_mist, at).r;
    vec3 curl = texture(u_mist, at * 2.1 + pull * 0.7).gba - 0.5;
    float fine = texture(u_mist, at * 2.6 + curl * 0.45).r;
    float wisp = 1.0 - abs(texture(u_mist, at * 5.3 + curl * 0.90).r * 2.0 - 1.0) * 2.2;
    float mixed = broad * 0.48 + fine * 0.38 + wisp * 0.14;

    return smoothstep(0.41, 0.72, mixed);
}

void main() {
    vec2 spot = v_spot * 2.0 - 1.0;
    vec3 way = u_ahead + u_right * ((spot.x - u_lens.z) * u_lens.x) + u_up * ((spot.y - u_lens.w) * u_lens.y);
    vec3 look = normalize(way);
    float floor_at = read_floor(way);
    float glance = 1.0 - clamp(-look.y, 0.0, 1.0);
    float mirror = (0.04 + 0.60 * pow(glance, 5.0)) * u_floor;
    float step_ = (FAR - NEAR) / float(STEPS);
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float behind = 0.0;
    float front = 0.0;
    float left = 1.0;

    for (int index = u_first; index < STEPS; index += 1) {
        float far = NEAR + (float(index) + grain) * step_;
        bool under = far > floor_at;
        vec3 place = u_eye + way * far;
        place.y = under ? -place.y : place.y;

        float thick = u_least + read_mist(place);
        float light = thick * read_lamp(place, under ? vec3(look.x, -look.y, look.z) : look);
        light *= under ? mirror : 1.0;
        left *= exp(-thick * step_ * 0.0055);
        light *= left * step_;

        if (far < u_split) front += light;
        else behind += light;
    }

    o_light = vec4(behind, front, floor_at < 1e5 ? mirror : 0.0, 1.0);
}
