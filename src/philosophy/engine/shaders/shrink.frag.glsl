in vec2 v_screen;
out vec4 color;

uniform vec2 u_step;
uniform sampler2D u_source;

void main() {
    vec2 place = v_screen * 0.5 + 0.5;
    vec3 total = texture(u_source, place).rgb * 4.0;
    total += texture(u_source, place + u_step * vec2(-1.0, -1.0)).rgb;
    total += texture(u_source, place + u_step * vec2(1.0, -1.0)).rgb;
    total += texture(u_source, place + u_step * vec2(-1.0, 1.0)).rgb;
    total += texture(u_source, place + u_step * vec2(1.0, 1.0)).rgb;

    color = vec4(min(total / 8.0, vec3(24.0)), 1.0);
}
