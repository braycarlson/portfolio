in vec2 v_screen;
out vec4 color;

uniform sampler2D u_extra;

const int haze_steps = 8;

void main() {
    vec3 ray = ray_at(v_screen);
    float seen = texture(u_extra, v_screen * 0.5 + 0.5).x;
    float limit = min(seen, 70.0);
    vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);

    float jitter = mod(cell.x * 4.0 + cell.y * 1.0 + 8.0 * mod(cell.x + cell.y, 2.0), 16.0) / 16.0
        + 0.03;

    float middle = dot(glass_center - u_eye, ray);

    float aside = sqrt(
        max(dot(glass_center - u_eye, glass_center - u_eye) - middle * middle, 0.0) + 1.0
    );

    float first = atan(-middle / aside);
    float last = atan((limit - middle) / aside);
    float total = 0.0;

    for (int index = 0; index < haze_steps; index += 1) {
        float turn = mix(first, last, (float(index) + jitter) / float(haze_steps));
        float reach = middle + aside * tan(turn);
        vec3 spot = u_eye + ray * reach;
        float drift = swell(spot * vec3(0.42, 0.75, 0.42) + vec3(-u_time * 0.11, u_time * 0.03, 0.0));
        float dense = mix(0.45, 1.55, drift) * exp(-0.12 * max(spot.y - 1.0, 0.0));
        float away = reach - middle;

        total += lamp_reach(spot, 0.5)
            * dense
            * (aside * aside + away * away)
            / aside
            * exp(-reach * haze_dense);
    }

    vec3 haze = warm_light * u_lamp * lamp_power * 0.0009 * total * (last - first) / float(haze_steps);

    color = vec4(haze + prop_air(ray, limit, jitter), seen);
}
