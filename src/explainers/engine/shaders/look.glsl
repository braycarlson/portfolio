layout(location = 0) out vec4 color;
layout(location = 1) out vec4 extra;

const float edge_blur = 0.15;
const float edge_reach = 1.5;
const float edge_strong = 0.15;
const float edge_tone = 0.03;
const float tone_blurred = 1000.0;

uniform sampler2D u_extra;
uniform vec2 u_pixel;
uniform int u_samples;

struct Look {
    float blur;
    vec3 light;
    float reach;
    float wet;
};

Look look_at(vec2 screen);

float edge_at(ivec2 here) {
    vec4 own = texelFetch(u_extra, here, 0);
    ivec2 last = textureSize(u_extra, 0) - 1;
    ivec2 aside = ivec2(1, 0);
    float most = 0.0;
    float sharp = abs(own.w);

    for (int index = 0; index < 4; index += 1) {
        vec4 beside = texelFetch(u_extra, clamp(here + aside, ivec2(0), last), 0);
        most = max(most, abs(beside.z - own.z));

        most = max(
            most,
            own.y > 0.0 && beside.y > 0.0
                ? 0.0
                : abs(min(beside.x, 70.0) - min(own.x, 70.0)) * edge_tone / edge_reach
        );

        sharp = min(sharp, abs(beside.w));
        aside = ivec2(-aside.y, aside.x);
    }

    return most - edge_tone - edge_blur * sharp;
}

void main() {
    ivec2 here = ivec2(gl_FragCoord.xy);
    float edge = u_samples > 1 ? edge_at(here) : 1.0;

    if (edge <= 0.0) discard;

    int samples = edge > edge_strong ? u_samples : min(u_samples, 2);
    float soft = abs(texelFetch(u_extra, here, 0).w) > blur_least ? tone_blurred : tone_sharp;
    vec2 aside = u_samples > 1 ? vec2(0.125, 0.375) : vec2(0.0);
    vec3 total = vec3(0.0);
    Look look;
    float blur = 1.0;

    for (int index = u_first; index < samples; index += 1) {
        vec2 screen = (gl_FragCoord.xy + aside) * u_pixel - 1.0;
        look = look_at(screen);

        if (abs(look.blur) > blur_least) look.light = min(look.light, vec3(blur_bright));
        if (u_samples > 1) look.light += haze_at(screen, look.reach);

        total += look.light / (look.light + soft);
        blur = abs(look.blur) < abs(blur) ? look.blur : blur;
        aside = index == 1 ? vec2(-aside.y, aside.x) : -aside;
    }

    total /= float(samples);
    color = vec4(total * soft / (1.0 - total), blur);
    extra = vec4(look.reach, look.wet, tone_at(look.light), look.blur);
}
