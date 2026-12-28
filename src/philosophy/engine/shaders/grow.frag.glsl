in vec2 v_screen;
out vec4 color;

uniform vec2 u_step;
uniform sampler2D u_source;

void main() {
    vec2 place = v_screen * 0.5 + 0.5;
    vec3 total = texture(u_source, place + u_step * vec2(-2.0, 0.0)).rgb;
    total += texture(u_source, place + u_step * vec2(2.0, 0.0)).rgb;
    total += texture(u_source, place + u_step * vec2(0.0, -2.0)).rgb;
    total += texture(u_source, place + u_step * vec2(0.0, 2.0)).rgb;
    total += texture(u_source, place + u_step * vec2(-1.0, 1.0)).rgb * 2.0;
    total += texture(u_source, place + u_step * vec2(1.0, 1.0)).rgb * 2.0;
    total += texture(u_source, place + u_step * vec2(-1.0, -1.0)).rgb * 2.0;
    total += texture(u_source, place + u_step * vec2(1.0, -1.0)).rgb * 2.0;

    color = vec4(total / 12.0, 1.0);
}
