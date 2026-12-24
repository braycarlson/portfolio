uniform sampler2D u_groups;
uniform sampler2D u_lines;
uniform sampler2D u_skins;
uniform vec3 u_eye;
uniform vec3 u_tones[8];
uniform vec4 u_flame;

out float v_across;
out float v_along;
out float v_below;
out float v_blur;
out float v_fade;
out float v_flame;
out float v_long;
out float v_wide;
flat out float v_order;
flat out float v_power;
flat out float v_seed;
flat out vec4 v_level;
flat out vec4 v_shape;
flat out vec3 v_tone;

const float FLAME_REACH = 5.0;
const float HALF_TURN = 3.14159265359;
const int COLUMNS = 7;
const int ROW = 512;
const int TONES = 8;

vec4 read_line(int point, int part) {
    return texelFetch(u_lines, ivec2((point % ROW) * 4 + part, point / ROW), 0);
}

void main() {
    int point = gl_VertexID / COLUMNS;
    float across = float(gl_VertexID % COLUMNS) / float(COLUMNS - 1) * 2.0 - 1.0;
    vec4 a = read_line(point, 0);
    vec4 b = read_line(point, 1);
    vec4 c = read_line(point, 2);
    vec4 d = read_line(point, 3);
    ivec2 spot = ivec2((point % ROW) * 2, point / ROW);
    vec4 bones = texelFetch(u_skins, spot, 0);
    vec4 weights = texelFetch(u_skins, spot + ivec2(1, 0), 0);
    mat3x4 pose = read_pose(uvec4(bones + 0.5), weights);
    vec3 place = vec4(a.xyz, 1.0) * pose;
    vec3 facing = normalize(vec4(b.xyz, 0.0) * pose);
    vec3 along = normalize(vec4(c.xyz, 0.0) * pose);
    vec3 side = normalize(cross(facing, along));
    float share = a.w / max(b.w, 0.01);
    int kind = int(d.y + 0.5);
    v_level = texelFetch(u_groups, ivec2(kind / TONES, 0), 0);
    v_shape = texelFetch(u_groups, ivec2(kind / TONES, 1), 0);
    v_tone = u_tones[kind % TONES];

    float press = mix(0.72, 1.0, smoothstep(0.0, 0.22, share)) * mix(0.62, 1.0, smoothstep(1.0, 0.72, share));
    float swing = v_shape.x * sin(HALF_TURN * share) * 0.26;
    float wide = c.w * mix(press, 1.0, v_shape.w) * v_shape.y + swing;
    v_blur = swing / max(wide, 0.0001);

    float angle = clamp(across * wide * 0.5 / d.x, -1.5, 1.5);
    vec3 bent = facing * cos(angle) + side * sin(angle);
    place += (bent - facing) * d.x + bent * 0.03;
    v_across = across;
    v_along = a.w;
    v_fade = dot(bent, normalize(u_eye - place));
    v_long = b.w;

    vec3 path = u_flame.xyz - place;
    float far = length(path) / FLAME_REACH;
    v_flame = max(0.0, dot(bent, normalize(path)) * 0.75 + 0.25) / (1.0 + far * far);
    v_power = u_flame.w;
    v_order = d.w;
    v_seed = d.z;
    v_wide = wide;
    v_below = u_flip < 0.0 ? -place.y : -1.0;
    gl_Position = project(place);
}
