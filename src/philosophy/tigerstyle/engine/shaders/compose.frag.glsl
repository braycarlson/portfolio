uniform float u_floor;
uniform float u_power;
uniform float u_smoky;
uniform float u_split;
uniform float u_veil;
uniform sampler2D u_haze;
uniform sampler2D u_picture;
uniform sampler2D u_smoke;
uniform sampler2D u_under;
uniform vec3 u_ahead;
uniform vec3 u_glow_tints[8];
uniform vec3 u_haze_deep;
uniform vec3 u_haze_middle;
uniform vec3 u_haze_pale;
uniform vec3 u_night;
uniform vec3 u_right;
uniform vec3 u_smoke_back;
uniform vec3 u_smoke_front;
uniform vec3 u_up;
uniform vec4 u_glow_spots[8];
uniform vec4 u_lens;

in vec2 v_spot;
out vec4 o_light;

const uint ENDLESS = 0x7f800000u;

bool is_lost(vec3 light) {
    return any(equal(floatBitsToUint(light) & ENDLESS, uvec3(ENDLESS)));
}

vec3 tint(float amount) {
    float light = amount * u_power;
    float share = 1.0 - exp(-light * 2.6);
    vec3 low = mix(u_haze_deep, u_haze_middle, smoothstep(0.04, 0.55, share));

    return mix(low, u_haze_pale, smoothstep(0.62, 1.0, share)) * light;
}

vec4 read_under(float floor_at) {
    float level = clamp((u_split + 1.0 - floor_at) / 12.0, 0.0, 1.0) * 3.2 + 0.4;
    vec2 apart = exp2(level) / vec2(textureSize(u_under, 0)) * 0.75;
    vec4 under = textureLod(u_under, v_spot, level) * 0.28;
    under += textureLod(u_under, v_spot + vec2(apart.x, apart.y * 1.8), level) * 0.18;
    under += textureLod(u_under, v_spot + vec2(-apart.x, apart.y * 1.8), level) * 0.18;
    under += textureLod(u_under, v_spot + vec2(apart.x, -apart.y * 1.8), level) * 0.18;
    under += textureLod(u_under, v_spot + vec2(-apart.x, -apart.y * 1.8), level) * 0.18;

    return under;
}

vec4 read_picture() {
    vec4 picture = texture(u_picture, v_spot);

    if (u_smoky <= 0.0) return picture;

    vec2 smoke = texture(u_smoke, v_spot).rg;
    float veil = smoke.g * SMOKE_VEIL;

    return picture * (1.0 - veil) + vec4(u_smoke_back * smoke.r + u_smoke_front * smoke.g, veil);
}

vec3 read_glow(vec4 spot, vec3 tone) {
    vec2 apart = (v_spot - spot.xy) * vec2(u_lens.x / u_lens.y, 1.0) / spot.z;
    float near = dot(apart, apart);

    return tone * (exp(-near * 5.0) * 2.6 + spot.w / (1.0 + near * 0.9) * exp(-near * 0.010));
}

void main() {
    vec4 picture = read_picture();
    vec4 haze = texture(u_haze, v_spot);
    vec2 spot = v_spot * 2.0 - 1.0;
    vec3 way = u_ahead + u_right * ((spot.x - u_lens.z) * u_lens.x) + u_up * ((spot.y - u_lens.w) * u_lens.y);
    float floor_at = u_floor > 0.0 ? read_floor(way) : NO_FLOOR;
    vec4 under = floor_at < 1200.0 ? read_under(floor_at) * u_floor : vec4(0.0);
    float hidden = clamp(max(picture.a, under.a), 0.0, 1.0);
    vec3 light = u_night + tint(haze.r) * pow(1.0 - hidden, 2.2);
    light += tint(haze.g * mix(1.0, u_veil, hidden) / (1.0 + haze.g * hidden * 0.5));
    float mirror = floor_at < 1200.0 ? read_mirror(normalize(way)) * u_floor : 0.0;
    light += under.rgb * mirror * 1.6 * (1.0 - picture.a) + picture.rgb;

    for (int index = 0; index < 8; index += 1) {
        if (u_glow_spots[index].z > 0.0) light += read_glow(u_glow_spots[index], u_glow_tints[index]);
    }

    o_light = vec4(is_lost(light) ? u_night : light, 1.0);
}
