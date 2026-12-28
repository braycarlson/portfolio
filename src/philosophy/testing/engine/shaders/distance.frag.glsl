const float FULL = 170.0;
const float START = 30.0;

uniform sampler2D u_depth;
uniform float u_focus;
uniform vec4 u_mist;
uniform sampler2D u_picture;
uniform vec2 u_quiet;
uniform sampler2D u_soft;

in vec2 v_spot;

out vec4 color;

void main() {
    float deep = texture(u_depth, v_spot).r;
    vec4 soft = texture(u_soft, v_spot);
    vec3 seen = mix(texture(u_picture, v_spot).rgb, soft.rgb, smoothstep(0.02, 0.35, soft.a));
    float grey = dot(seen, vec3(0.2126, 0.7152, 0.0722));
    float off = measure(deep) - u_focus;
    float share = smoothstep(START, FULL, abs(off));
    float misty = off > 0.0 ? u_mist.a : 0.0;
    vec3 calm = mix(vec3(grey), seen, u_quiet.x) * u_quiet.y;
    color = vec4(mix(seen, mix(calm, u_mist.rgb, misty), share), 1.0);
    gl_FragDepth = deep;
}
