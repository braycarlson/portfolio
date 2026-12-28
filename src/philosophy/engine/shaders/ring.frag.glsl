in vec2 v_apart;
flat in vec4 v_look;
flat in vec4 v_place;
in vec2 v_shore;
out vec4 color;

uniform sampler2D u_table;

void main() {
    float far = length(v_apart);
    vec2 size = vec2(textureSize(u_table, 0));
    vec2 place = vec2(far / ring_far, v_look.x / ring_late);
    vec4 tap = textureLod(u_table, (place * (size - 1.0) + 0.5) / size, 0.0);
    vec2 wave = mix(tap.xy, tap.zw, v_look.y) * v_place.w * shore_at(v_shore);
    wave *= 1.0 - smoothstep(0.8, 1.0, far / v_look.w);

    color = vec4(wave.x, wave.y / v_place.z * v_apart / max(far, 0.0001), 0.0);
}
