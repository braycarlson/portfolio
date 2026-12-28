uniform float u_fill;
uniform float u_rim;
uniform highp sampler2DShadow u_shade;
uniform mat3 u_lamp_turn;
uniform mat4 u_lamp_view;
uniform sampler2D u_gobo;
uniform vec3 u_lamp;
uniform vec4 u_cone;

const float BIAS = 0.0006;
const float NEAREST = 0.0001;

vec3 read_aim(vec3 path) {
    vec3 aimed = path * u_lamp_turn;

    return vec3(aimed.xy * 0.5 / u_rim + aimed.z * 0.5, aimed.z);
}

float read_direct(vec3 aimed, vec4 seen) {
    if (aimed.z <= 0.0) return 0.0;

    float direct = textureLod(u_gobo, aimed.xy / aimed.z, 0.0).r;

    if (min(direct, seen.w - 0.5) <= 0.0) return direct;

    return direct * texture(u_shade, seen.xyz / seen.w);
}

float read_phase(float along, float square) {
    float g = u_cone.z;
    float near = inversesqrt(1.0 + g * g + 2.0 * g * along * inversesqrt(square + NEAREST));
    float phase = (1.0 - g * g) * near * near * near * 0.25 + 0.10;

    return phase / (1.0 + square * u_cone.w);
}

vec4 read_seen(vec4 place) {
    vec4 seen = u_lamp_view * place;

    return vec4(seen.xyz * 0.5 + seen.w * vec3(0.5, 0.5, 0.5 - BIAS), seen.w);
}

float read_lamp(vec3 place, vec3 look) {
    vec3 path = place - u_lamp;
    float direct = read_direct(read_aim(path), read_seen(vec4(place, 1.0)));

    return (direct + u_fill) * read_phase(dot(path, look), dot(path, path));
}
