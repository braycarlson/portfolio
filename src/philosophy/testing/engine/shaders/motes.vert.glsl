const float CLEARANCE = 20.0;
const float DIMS = 1.7;
const int LOOKS = 5;

uniform sampler2D u_far_depth;
uniform mat4 u_view;
uniform vec3 u_drift;
uniform vec3 u_low;
uniform vec3 u_high;
uniform vec4 u_manner;
uniform vec4 u_tint;
uniform float u_long;
uniform float u_sharp;
uniform float u_spread;
uniform float u_time;
uniform float u_way;

out vec2 v_corner;
flat out vec3 v_color;
flat out float v_soft;

vec4 draw_lots(float ticket) {
    vec4 p = fract(vec4(ticket) * vec4(0.1031, 0.1030, 0.0973, 0.1099) + u_manner.w * 0.137);
    p += dot(p, p.wzxy + 33.33);

    return fract((p.xxyz + p.yzzw) * p.zywx);
}

float find_open(vec4 seat, float wide) {
    float open = 0.0;

    for (int i = 0; i < LOOKS; i += 1) {
        float turn = float(i) * 1.5707963;
        vec2 off = i == 0 ? vec2(0.0) : vec2(cos(turn), sin(turn)) * wide;
        vec4 look = seat + u_view * vec4(off, 0.0, 0.0);
        float other = measure(textureLod(u_far_depth, look.xy / look.w * 0.5 + 0.5, 0.0).r);
        open += step(seat.w - CLEARANCE, other);
    }

    return open / float(LOOKS);
}

void main() {
    float ticket = float(gl_InstanceID) + 1.0;
    vec4 lot = draw_lots(ticket);
    vec4 more = draw_lots(ticket + 517.0);
    float clock = u_time * u_manner.y;
    vec3 roam = vec3(
        sin(clock * mix(0.21, 0.47, more.x) + lot.w * 40.0) * 62.0 + sin(clock * mix(0.8, 1.4, more.y) + lot.x * 17.0) * 14.0,
        sin(clock * mix(0.30, 0.63, more.z) + lot.y * 31.0) * 24.0 + cos(clock * mix(0.9, 1.7, more.w) + lot.z * 23.0) * 7.0,
        cos(clock * mix(0.18, 0.39, more.y) + lot.x * 29.0) * 50.0
    );
    vec3 room = u_high - u_low;
    vec3 place = u_low + mod(lot.xyz * room + u_drift * u_time - vec3(u_way, 0.0, 0.0), room);
    place += roam;
    place.y = max(place.y, 5.0);
    float beat = sin(u_time * mix(0.7, 1.6, more.x) + lot.w * 60.0);
    float lit = mix(1.0, smoothstep(-0.15, 0.75, beat), u_manner.z);
    vec4 seat = u_view * vec4(place, 1.0);
    float crisp = u_manner.x * mix(0.65, 1.35, more.z);
    v_soft = blurred(seat.w);
    float size = crisp + v_soft * u_spread;
    float dim = pow(crisp / size, DIMS);
    v_corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
    vec2 along = normalize(u_drift.xy + vec2(0.0, -1e-4));
    vec2 streak = along * v_corner.y * u_long + vec2(-along.y, along.x) * v_corner.x * size;
    vec2 off = u_long > 0.0 ? streak : v_corner * size;
    v_color = u_tint.rgb * lit * u_tint.a * dim * find_open(seat, size);
    gl_Position = u_view * vec4(place + vec3(off, 0.0), 1.0);
    vec4 near = u_view * vec4(place.xy, max(place.z, u_sharp - 1.0), 1.0);
    gl_Position.z = near.z / near.w * gl_Position.w;

    if (lit < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
