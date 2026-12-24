in vec3 v_home;
in vec3 v_spot;
flat in int v_index;
flat in vec4 v_turn;
flat in float v_warm;
out vec4 color;

uniform vec3 u_eye;
uniform sampler2D u_extra;
uniform float u_flip;
uniform vec4 u_seeds[96];
uniform vec2 u_size;

void main() {
    vec3 home = normalize(v_home);

    if (home.y > 0.0) discard;

    vec3 own = u_seeds[v_index].xyz;
    vec3 beside = vec3(0.0, 1.0, 0.0);
    float chip = 1.0;
    float edge = -home.y * glass_radius;

    for (int index = 0; index < 96; index += 1) {
        if (index == v_index) continue;

        vec3 apart = own - u_seeds[index].xyz;
        float away = dot(home, apart) * inversesqrt(dot(apart, apart)) * glass_radius;

        if (away < edge) {
            edge = away;
            beside = -apart;
            chip = fract(sin(float(v_index * 97 + index) * 12.9898) * 43758.5453);
        }
    }

    if (edge < 0.0) discard;

    vec4 extra = texture(u_extra, gl_FragCoord.xy / u_size);
    vec3 seen = u_flip > 0.5 ? vec3(v_spot.x, -v_spot.y, v_spot.z) : v_spot;
    vec3 ray = normalize(v_spot - u_eye);
    float share = step(length(seen - u_eye), extra.x + 0.03);

    if (u_flip > 0.5) {
        share = v_spot.y < 0.0 ? 0.0 : extra.y;
    } else if (v_spot.y < 0.0) {
        share = extra.y > 0.0 ? (1.0 - extra.y) * exp(v_spot.y * 2.6 / max(-ray.y, 0.2)) : 0.0;
    }

    vec3 normal = turned(home, v_turn);
    vec3 cut = turned(normalize(beside), v_turn);

    float hot = u_lamp
        * rim_bright
        * (1.0 - smoothstep(0.6, 1.1, -home.y * glass_radius / glass_thick));

    float facing = abs(dot(normal, ray));
    float wide = glass_thick * (0.18 + 0.72 * sqrt(max(1.0 - facing * facing, 0.0)));
    float rough = 1.0 - smoothstep(0.55 * wide, wide, edge);
    vec3 bent = reflect(ray, dot(cut, ray) > 0.0 ? -cut : cut);
    vec3 toward = glass_center - v_spot;
    float lamped = u_lamp * lamp_power / (1.0 + dot(toward, toward));
    vec3 facet = cold_light * key_bright * 0.45 * window(bent, 0.45) + sky_light(cut) * 2.0;
    facet += warm_light * (0.16 * lamped + 0.5 * v_warm) * (0.06 + 1.3 * chip * chip * chip);

    vec3 total = shell(normal, ray, 0.6 * u_lamp).rgb
        + warm_light * v_warm * 0.08
        + facet * rough
        + warm_light * hot;

    color = vec4(total * share, 0.0);
}
