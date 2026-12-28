uniform float u_breath;
uniform float u_ring;
uniform float u_row;
uniform float u_scale;
uniform float u_step;
uniform float u_time;
uniform highp sampler3D u_flow;
uniform int u_fresh;
uniform sampler2D u_places;
uniform vec3 u_push;
uniform vec4 u_puffs[4];
uniform vec4 u_stir;
uniform vec3 u_stir_way;

out vec4 o_place;

const float LEVEL = 64.0;
const float LEVELS = 31.0;
const float TURN = 6.28318530718;

vec3 read_flow(vec3 at) {
    return (texture(u_flow, at).xyz - 0.5) * 2.0 * FLOW_MOST;
}

vec3 read_ring(float angle) {
    if (length(u_push) < 0.1) return vec3(cos(angle), 0.0, sin(angle));

    vec3 side = normalize(cross(u_push, vec3(0.0, 1.0, 0.0)));
    vec3 up = normalize(cross(side, u_push));

    return side * cos(angle) + up * sin(angle);
}

vec3 read_wind(vec3 at, float age, float angle) {
    vec3 place = at / u_scale;
    float loose = smoothstep(0.20, 1.4, age);
    float late = smoothstep(0.3, 3.0, age);
    vec3 drift = vec3(u_time * 0.016, -u_time * 0.026, u_time * 0.012);
    vec3 wind = vec3(-1.45 * late, mix(1.9, 0.40, smoothstep(0.0, 2.6, age)), -0.10 * late);
    float spread = 0.20 * smoothstep(0.15, 1.0, age) * (1.0 - smoothstep(2.0, 6.0, age));
    spread *= 1.0 + 0.75 * sin(angle * 2.0 + u_time * 0.45) + 0.35 * sin(angle * 3.0 - u_time * 0.7);
    wind += vec3(cos(angle), 0.35 * sin(angle + 1.1), sin(angle)) * spread;
    wind += u_push * exp(-age * 1.7) + read_ring(angle) * length(u_push) * 0.20 * exp(-age * 1.5);
    wind += read_flow(place * 0.040 + drift * 0.6) * 0.80 * loose;
    wind += read_flow(place * 0.105 + drift * 1.4 + 0.37) * 0.90 * loose;
    wind += read_flow(place * 0.270 + drift * 2.6 + 0.71) * 0.62 * smoothstep(0.35, 1.8, age);
    wind += read_flow(place * 0.620 + drift * 4.0 + 0.19) * 0.16 * late;

    return wind * u_scale;
}

void main() {
    ivec2 cell = ivec2(gl_FragCoord.xy);
    ivec2 size = textureSize(u_places, 0);
    vec4 old = texelFetch(u_places, cell, 0);
    float angle = float(cell.x) / float(size.x) * TURN;
    float spent = u_step;
    int fresh = (int(u_row + 0.5) - cell.y + size.y) % size.y;

    if (fresh < u_fresh) {
        vec4 puff = u_puffs[fresh];
        old = vec4(puff.xyz + read_ring(angle) * u_ring * u_scale, u_breath > 0.01 ? LEVEL * floor(u_breath * LEVELS + 0.5) : -1.0);
        spent = puff.w;
    }

    float age = old.w < 0.0 ? 0.0 : mod(old.w, LEVEL);
    vec3 half_ = old.xyz + read_wind(old.xyz, age, angle) * spent * 0.5;
    vec3 wind = read_wind(half_, age + spent * 0.5, angle);
    vec3 away = old.xyz - u_stir.xyz;
    wind += u_stir_way * exp(-dot(away, away) / 14.0) * u_stir.w;
    o_place = vec4(old.xyz + wind * spent, old.w < 0.0 ? old.w : old.w + spent);
}
