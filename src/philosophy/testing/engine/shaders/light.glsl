const int LAMPS = 8;
const float LAMP_NEAR = 34.0;

uniform sampler2D u_leaves;
uniform vec4 u_fog;
uniform vec4 u_fog_reach;
uniform vec4 u_lamps[LAMPS];
uniform vec3 u_lamp_tints[LAMPS];
uniform vec3 u_eye;
uniform vec3 u_sky;
uniform vec3 u_soil;
uniform vec3 u_sun;
uniform vec3 u_sun_tint;
uniform vec4 u_dapple;
uniform float u_time;
uniform float u_way;

float wrapped(float facing, float wrap) {
    return clamp((facing + wrap) / (1.0 + wrap), 0.0, 1.0);
}

float dappled(vec3 place) {
    vec2 spot = place.xz - u_sun.xz / u_sun.y * place.y + vec2(u_way, 0.0);
    vec2 near = spot / u_dapple.x + vec2(sin(u_time * 0.31), cos(u_time * 0.23)) * 0.012;
    vec2 far = spot.yx / (u_dapple.x * 2.0) + vec2(cos(u_time * 0.17), sin(u_time * 0.13)) * 0.010;
    float open = texture(u_leaves, near).r * 0.55 + texture(u_leaves, far).r * 0.65;

    return mix(1.0, smoothstep(u_dapple.z, u_dapple.w, open), u_dapple.y);
}

vec3 gather(vec3 place, vec3 normal, vec4 shades, float wrap) {
    vec3 light = mix(u_soil, u_sky, normal.y * 0.5 + 0.5) * (1.0 - shades.a);
    light += u_sun_tint * wrapped(dot(normal, u_sun), wrap) * dappled(place) * (1.0 - shades.r);

    for (int i = 0; i < LAMPS; i += 1) {
        vec3 way = u_lamps[i].xyz - place;
        float reach = u_lamps[i].w;
        float away = dot(way, way);

        if (away >= reach * reach) continue;

        float far = sqrt(away);
        float share = far / reach;
        float window = 1.0 - share * share;
        float fall = window * window / (1.0 + share * share * 14.0);
        float shade = i == 0 ? shades.g : i == 1 ? shades.b : 0.0;
        light += u_lamp_tints[i] * fall * wrapped(dot(normal, way / max(far, 1.0)), wrap) * (1.0 - shade);
    }

    return light;
}

vec3 haze(vec3 color, vec3 place) {
    float far = max(distance(u_eye, place) - u_fog_reach.x, 0.0);
    float low = exp(-max(place.y, 0.0) / u_fog_reach.z);
    float share = 1.0 - exp(-far * u_fog.a * (1.0 + low * u_fog_reach.w));

    return mix(color, u_fog.rgb, min(share, u_fog_reach.y));
}
