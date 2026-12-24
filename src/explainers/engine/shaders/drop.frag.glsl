in float v_share;
in vec3 v_spot;
in vec4 v_trail;
out vec4 color;

const float drop_soft = 0.3;

uniform sampler2D u_extra;
uniform vec2 u_span;

vec3 seen_along(vec3 way) {
    vec3 above = vec3(way.x, abs(way.y), way.z);
    vec3 toward = glass_center - v_spot;
    float far = max(length(toward), glass_radius);
    float lamp = smoothstep(1.0 - glass_radius / far, 1.0, dot(way, toward) / far);

    return (sky(above) + key_glare(above, drop_soft)) * (way.y > 0.0 ? 1.0 : 0.06)
        + warm_light * u_lamp * 4.0 * lamp;
}

void main() {
    vec2 place = (gl_PointCoord * 2.0 - 1.0) * vec2(v_trail.w, -v_trail.w);
    float along = clamp(dot(place, v_trail.xy) / max(dot(v_trail.xy, v_trail.xy), 1.0e-6), -1.0, 1.0);
    vec2 disc = (place - v_trail.xy * along) / v_trail.z;
    float off = length(disc);
    float edge = 0.6 / v_trail.z;
    float share = v_share * (1.0 - smoothstep(1.0 - edge, 1.0 + edge, off));
    float seen = texture(u_extra, gl_FragCoord.xy / u_span).x + 0.03;

    if (share <= 0.0 || distance(v_spot, u_eye) > seen) discard;

    vec3 ray = normalize(v_spot - u_eye);
    disc /= max(off, 1.0);
    vec3 normal = normalize(u_basis * vec3(disc, -sqrt(max(1.0 - dot(disc, disc), 0.0))));
    vec3 inside = refract(ray, normal, 0.75);
    vec3 back = normal - 2.0 * dot(inside, normal) * inside;
    vec3 through = refract(inside, -back, 1.333);
    vec3 light = mix(
        seen_along(through),
        seen_along(reflect(ray, normal)),
        mirror_share(-dot(ray, normal))
    );

    share *= mix(0.4, 1.0, min(off, 1.0));
    color = vec4(light * share, share);
}
