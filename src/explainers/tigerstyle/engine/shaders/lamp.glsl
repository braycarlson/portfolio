uniform float u_blades;
uniform float u_fan;
uniform float u_fill;
uniform highp sampler2DShadow u_shade;
uniform mat4 u_lamp_view;
uniform vec3 u_lamp;
uniform vec3 u_lamp_way;
uniform vec4 u_cone;

float read_fan(vec3 ray) {
    vec3 side = normalize(cross(u_lamp_way, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(side, u_lamp_way);
    vec2 apart = vec2(dot(ray, side), dot(ray, up)) / max(dot(ray, u_lamp_way), 0.05);
    float reach = length(apart);
    float blade = sin(atan(apart.y, apart.x) * 5.0 - u_fan + reach * 2.2);
    float open = smoothstep(-0.55, 0.45, blade) * smoothstep(0.02, 0.09, reach);

    return mix(1.0 - 0.68 * u_blades, 1.0, open);
}

float read_shade(vec3 place) {
    vec4 seen = u_lamp_view * vec4(place, 1.0);

    if (seen.w < 0.5) return 1.0;

    vec3 spot = seen.xyz / seen.w * 0.5 + 0.5;

    return texture(u_shade, vec3(spot.xy, spot.z - 0.0006));
}

float read_lamp(vec3 place, vec3 look) {
    vec3 path = place - u_lamp;
    float distant = length(path);
    vec3 ray = path / distant;
    float aimed = smoothstep(u_cone.x, u_cone.y, dot(ray, u_lamp_way));
    float g = u_cone.z;
    float phase = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(ray, -look), 1.5) * 0.25 + 0.10;
    float direct = aimed > 0.0 ? aimed * read_fan(ray) * read_shade(place) : 0.0;

    return (direct + u_fill) * phase / (1.0 + distant * distant * u_cone.w);
}
