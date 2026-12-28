uniform float u_floor;
uniform float u_layers;
uniform float u_least;
uniform float u_level;
uniform float u_split;
uniform float u_time;
uniform highp sampler2DArray u_fog;
uniform vec3 u_ahead;
uniform vec3 u_right;
uniform vec3 u_up;
uniform vec4 u_lens;

in vec2 v_spot;
out vec4 o_light;

const float FAR = 92.0;
const float NEAR = 14.0;
const float STEPS = 28.0;
const float STRIDE = (FAR - NEAR) / STEPS;
const vec3 DRIFT = vec3(0.0021, -0.0025, 0.0010);
const vec3 FINE = vec3(0.012, 0.026, 0.012);
const vec3 MIRROR = vec3(1.0, -1.0, 1.0);

struct Smoke {
    float behind;
    float front;
    float left;
};

void march(inout Smoke smoke, vec3 eye, vec3 way, float share, float first, float last) {
    vec3 path = eye - u_lamp;
    vec3 aimed_from = read_aim(path);
    vec3 aimed_by = read_aim(way);
    vec4 seen_from = read_seen(vec4(eye, 1.0));
    vec4 seen_by = read_seen(vec4(way, 0.0));
    vec3 fog_from = eye * FINE + u_time * DRIFT;
    vec3 fog_by = way * FINE;
    float along_from = dot(path, way);
    float along_by = dot(way, way);
    float apart = dot(path, path);
    float once = inversesqrt(along_by);

    for (float step = first; step < last; step += 1.0) {
        float far = NEAR + step * STRIDE;
        float along = along_from + along_by * far;
        float square = apart + (along_from + along) * far;
        vec3 fog = fog_from + fog_by * far;
        float thick = u_least + textureLod(u_fog, vec3(fog.xy, fract(fog.z) * u_layers - 0.5), u_level).r;
        float light = read_direct(aimed_from + aimed_by * far, seen_from + seen_by * far);
        light = (light + u_fill) * read_phase(along * once, square) * thick;
        smoke.left *= 1.0 - thick * STRIDE * 0.0055;
        light *= smoke.left * STRIDE * share;

        float ahead = clamp((u_split - far) / STRIDE + 0.5, 0.0, 1.0);
        smoke.front += light * ahead;
        smoke.behind += light * (1.0 - ahead);
    }
}

void main() {
    vec2 spot = v_spot * 2.0 - 1.0;
    vec3 way = u_ahead + u_right * ((spot.x - u_lens.z) * u_lens.x) + u_up * ((spot.y - u_lens.w) * u_lens.y);
    float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float mirror = read_mirror(normalize(way)) * u_floor;
    float under = grain + clamp(floor((read_floor(way) - NEAR) / STRIDE - grain) + 1.0, 0.0, STEPS);
    Smoke smoke = Smoke(0.0, 0.0, 1.0);
    march(smoke, u_eye, way, 1.0, grain, under - 0.5);

    if (mirror > 0.0) march(smoke, u_eye * MIRROR, way * MIRROR, mirror, under, STEPS + grain - 0.5);

    o_light = vec4(smoke.behind, smoke.front, 0.0, 1.0);
}
