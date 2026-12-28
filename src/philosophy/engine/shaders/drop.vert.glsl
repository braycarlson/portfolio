layout(location = 0) in vec4 a_spot;
layout(location = 1) in vec4 a_pace;

const float drop_least = 0.7;
const float drop_shutter = 0.0025;

uniform vec2 u_span;

out float v_share;
out vec3 v_spot;
out vec4 v_trail;

void main() {
    vec3 ahead = a_pace.xyz * drop_shutter;
    vec4 seen = project(a_spot.xyz);
    vec4 first = project(a_spot.xyz - ahead);
    vec4 last = project(a_spot.xyz + ahead);
    vec2 trail = 0.25 * u_span * (last.xy / last.w - first.xy / first.w);
    float round = 0.5 * u_span.y * a_spot.w / (u_lens.y * seen.w);
    float wide = max(round, drop_least);
    float reach = length(trail) + wide + 1.0;

    v_share = round * round / (wide * (wide + 1.27 * length(trail)));
    v_spot = a_spot.xyz;
    v_trail = vec4(trail, wide, reach);
    gl_PointSize = 2.0 * reach;
    gl_Position = seen;
}
