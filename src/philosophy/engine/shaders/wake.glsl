uniform vec4 u_heads[wake_total];
uniform vec4 u_homes[wake_total];
uniform sampler2D u_profiles;

vec2 spun(vec2 one, vec2 other) {
    return vec2(one.x * other.x - one.y * other.y, one.x * other.y + one.y * other.x);
}

vec2 near_at(float far, float hole) {
    float share = clamp((far - hole - wake_close) / (wake_apart - wake_close), 0.0, 1.0);
    float steep = 6.0 * share * (1.0 - share) / (wake_apart - wake_close);

    return vec2(1.0 - share * share * (3.0 - 2.0 * share), -steep);
}

vec3 part_of(vec3 wake, vec2 share, vec2 apart) {
    return vec3(wake.x * share.x, wake.yz * share.x + wake.x * share.y * apart);
}

vec3 wake_at(vec2 apart, int index) {
    vec4 head = u_heads[index];
    float hole = u_homes[index].z;
    float far = max(length(apart), 1.0e-4);
    float lip = wake_lip * smoothstep(0.0, 0.4, hole);
    float edge = hole + 0.5 * lip;
    float home = sqrt(max(far * far - edge * edge, 0.0));

    if (far <= hole || home >= wake_far) return vec3(0.0);

    vec2 size = vec2(textureSize(u_profiles, 0));
    vec2 place = vec2(sqrt(home / wake_far) * (size.x - 1.0) + 0.5, float(index) + 0.5) / size;
    vec2 tap = textureLod(u_profiles, place, 0.0).xy;
    float share = lip > 0.0 ? min((far - hole) / lip, 1.0) : 1.0;
    float rise = share * share * (3.0 - 2.0 * share);
    float slope = tap.y * rise * far / max(home, 0.02);
    float height = tap.x * rise;

    if (share < 1.0) slope += tap.x * 6.0 * share * (1.0 - share) / lip;

    vec2 way = apart / far;
    float near = inversesqrt(far * far + wake_near * wake_near);
    float ahead = dot(head.xy, apart);
    float gain = 1.0 + ahead * near;
    vec2 steep = height * near * (head.xy - apart * ahead * near * near);
    float broken = length(head.zw);

    if (broken > 0.0) {
        vec2 one = spun(way, head.zw / broken);
        vec2 two = spun(one, one);
        vec2 four = spun(two, two);
        vec2 five = spun(four, one);
        vec2 seven = spun(five, two);
        vec2 more = spun(spun(five, four), four);
        float square = far * far;
        float inner = square * square / (square * square + 0.0625);
        float rough = broken * inner * exp(-wake_rough * home * home);
        float lobe = rough * (0.45 * five.x + 0.35 * seven.x + 0.30 * more.x);
        float turning = -rough * (2.25 * five.y + 2.45 * seven.y + 3.90 * more.y);
        float fading = 4.0 * (1.0 - inner) / far - 2.0 * wake_rough * far;
        gain += lobe;
        steep += fading * lobe * height * way + height * turning / far * vec2(-way.y, way.x);
    }

    return vec3(height * gain, steep + slope * gain * way);
}
