in vec2 v_apart;
flat in int v_index;
in vec2 v_shore;
out vec4 color;

uniform int u_open_count;

void main() {
    float far = max(length(v_apart), 1.0e-4);
    vec3 wake = wake_at(v_apart, v_index) * shore_at(v_shore);
    vec2 near = v_index < u_open_count ? near_at(far, u_homes[v_index].z) : vec2(0.0);

    color = vec4(
        part_of(wake, vec2(1.0 - near.x, -near.y), v_apart / far),
        1.15 * near.x * abs(wake.x)
    );
}
