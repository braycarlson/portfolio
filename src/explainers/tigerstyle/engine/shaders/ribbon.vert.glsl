uniform float u_body;
uniform float u_dense;
uniform float u_life;
uniform float u_row;
uniform float u_scale;
uniform mat4 u_view;
uniform sampler2D u_places;
uniform vec3 u_eye;

centroid out float v_lamp;
centroid out float v_thick;

const float LEVEL = 64.0;
const float LEVELS = 31.0;

float read_age(vec4 cell) {
    return cell.w < 0.0 ? -1.0 : mod(cell.w, LEVEL);
}

vec4 read(int column, int age, ivec2 size) {
    int row = (int(u_row + 0.5) - age + size.y * 2) % size.y;

    return texelFetch(u_places, ivec2((column + size.x) % size.x, row), 0);
}

void main() {
    ivec2 size = textureSize(u_places, 0);
    int column = gl_VertexID % (size.x + 1);
    int age = gl_VertexID / (size.x + 1);
    vec4 here = read(column, age, size);
    vec4 newer = read(column, max(age - 1, 0), size);
    vec4 older = read(column, min(age + 1, size.y - 2), size);
    vec4 left = read(column - 1, age, size);
    vec4 right = read(column + 1, age, size);
    vec3 side = right.xyz - left.xyz;
    vec3 along = older.xyz - newer.xyz;
    float spent = max(read_age(older) - read_age(newer), 0.0001);
    vec3 look = normalize(here.xyz - u_eye);
    float area = abs(dot(cross(side, along / spent), look));
    float old = read_age(here);
    float strength = here.w < 0.0 ? 0.0 : floor(here.w / LEVEL) / LEVELS;
    float alive = here.w < 0.0 ? 0.0 : smoothstep(u_life, u_life * 0.45, old) * strength * strength;
    float across = max(distance(left.xyz, here.xyz), distance(right.xyz, here.xyz));
    float ahead = max(distance(newer.xyz, here.xyz), distance(older.xyz, here.xyz));
    alive *= smoothstep(0.44, 0.13, max(across, ahead) / u_scale);
    v_lamp = read_lamp(here.xyz, look);
    float most = mix(u_dense, 0.7, smoothstep(0.8, 5.5, old));
    v_thick = most * (1.0 - exp(-u_body / max(area / (u_scale * u_scale), 0.0004) / most)) * alive;
    gl_Position = u_view * vec4(here.xyz, 1.0);
}
