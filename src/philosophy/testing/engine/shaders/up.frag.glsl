uniform sampler2D u_picture;

in vec2 v_spot;

out vec4 color;

void main() {
    vec2 pixel = 0.5 / vec2(textureSize(u_picture, 0));
    vec3 sum = texture(u_picture, v_spot + pixel * vec2(-2.0, 0.0)).rgb;
    sum += texture(u_picture, v_spot + pixel * vec2(2.0, 0.0)).rgb;
    sum += texture(u_picture, v_spot + pixel * vec2(0.0, -2.0)).rgb;
    sum += texture(u_picture, v_spot + pixel * vec2(0.0, 2.0)).rgb;
    sum += texture(u_picture, v_spot + pixel * vec2(-1.0, -1.0)).rgb * 2.0;
    sum += texture(u_picture, v_spot + pixel * vec2(1.0, -1.0)).rgb * 2.0;
    sum += texture(u_picture, v_spot + pixel * vec2(-1.0, 1.0)).rgb * 2.0;
    sum += texture(u_picture, v_spot + pixel * vec2(1.0, 1.0)).rgb * 2.0;
    color = vec4(sum / 12.0, 1.0);
}
