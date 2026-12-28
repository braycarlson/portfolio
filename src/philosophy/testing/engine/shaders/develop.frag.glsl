uniform sampler2D u_picture;
uniform sampler2D u_before;
uniform sampler2D u_bloom;
uniform vec4 u_grade;
uniform vec3 u_shadow_tint;
uniform float u_shut;
uniform float u_stay;
uniform sampler2D u_veil;

in vec2 v_spot;

out vec4 color;

const float KNEE = 0.72;

vec3 compressed(vec3 light) {
    float peak = max(light.r, max(light.g, light.b));

    if (peak < KNEE) return light;

    float room = 1.0 - KNEE;
    float shown = 1.0 - room * room / (peak + room - KNEE);
    float pale = 1.0 - 1.0 / (0.16 * (peak - shown) + 1.0);

    return mix(light * shown / peak, vec3(shown), pale);
}

float grain(vec2 spot) {
    return fract(52.9829189 * fract(dot(spot, vec2(0.06711056, 0.00583715))));
}

void main() {
    vec4 veil = texture(u_veil, v_spot);
    vec3 light = texture(u_picture, v_spot).rgb * (1.0 - veil.a) + veil.rgb;
    light += texture(u_bloom, v_spot).rgb * u_grade.x;
    light *= u_grade.y;

    vec2 off = v_spot - 0.5;
    light *= 1.0 - dot(off, off) * u_grade.z;
    float grey = dot(light, vec3(0.2126, 0.7152, 0.0722));
    light = mix(vec3(grey), light, u_grade.w);
    light += u_shadow_tint * exp(-grey * 9.0);
    light = compressed(max(light, 0.0)) * (1.0 - u_shut);
    vec3 shown = mix(light * 12.92, 1.055 * pow(max(light, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, light));

    if (u_stay > 0.0) shown = mix(shown, texture(u_before, v_spot).rgb, u_stay);

    color = vec4(shown + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
