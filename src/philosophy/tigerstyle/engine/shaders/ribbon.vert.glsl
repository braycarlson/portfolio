uniform float u_body;
uniform float u_dense;
uniform float u_life;
uniform float u_row;
uniform float u_scale;
uniform float u_sparse;
uniform mat4 u_view;
uniform sampler2D u_places;
uniform vec3 u_eye;

out float v_lamp;
out float v_thick;

const float LEVEL = 64.0;
const float LEVELS = 31.0;
const int WIDTH = 8;

float read_age(vec4 cell) {
    return cell.w < 0.0 ? -1.0 : mod(cell.w, LEVEL);
}

vec4 read(int column, int age, ivec2 size) {
    int row = (int(u_row + 0.5) - age + size.y * 2) % size.y;

    return texelFetch(u_places, ivec2((column + size.x) % size.x, row), 0);
}

void main() {
    ivec2 size = textureSize(u_places, 0);
    int column = gl_VertexID % (WIDTH + 1) + gl_InstanceID * WIDTH;
    int age = gl_VertexID / (WIDTH + 1);
    vec4 here = read(column, age, size);
    vec4 newer = read(column, max(age - 1, 0), size);
    vec4 older = read(column, min(age + 1, size.y - 2), size);
    vec4 left = read(column - 1, age, size);
    vec4 right = read(column + 1, age, size);
    vec4 before = read(column + 1, max(age - 1, 0), size);
    vec4 behind = read(column - 1, min(age + 1, size.y - 2), size);
    vec3 side = (right.xyz - left.xyz) * 0.5 / u_sparse;
    vec3 along = older.xyz - newer.xyz;
    float spent = max(read_age(older) - read_age(newer), 0.0001);
    vec3 look = normalize(here.xyz - u_eye);
    float area = abs(dot(cross(side, along / spent), look));
    float old = read_age(here);
    float strength = here.w < 0.0 ? 0.0 : floor(here.w / LEVEL) / LEVELS;
    float alive = here.w < 0.0 ? 0.0 : (1.0 - smoothstep(u_life * 0.45, u_life, old)) * strength * strength;
    float across = max(distance(left.xyz, here.xyz), distance(right.xyz, here.xyz));
    float ahead = max(distance(newer.xyz, here.xyz), distance(older.xyz, here.xyz));
    float aslant = max(distance(before.xyz, here.xyz), distance(behind.xyz, here.xyz)) * 0.5;
    alive *= 1.0 - smoothstep(0.26, 0.88, max(max(across, ahead), aslant) / u_scale / sqrt(u_sparse));
    v_lamp = read_lamp(here.xyz, look);
    float most = mix(u_dense, 0.7, smoothstep(0.8, 5.5, old));
    v_thick = most * (1.0 - exp(-u_body / max(area / (u_scale * u_scale), 0.0004) / most)) * alive;
    gl_Position = u_view * vec4(here.xyz, 1.0);

    if (alive <= 0.0) gl_Position.z = gl_Position.w * 1.0001;
}
