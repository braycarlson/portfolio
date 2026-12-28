uniform sampler2DArray u_colors;
uniform sampler2DArray u_reliefs;
uniform vec3 u_glow;

const vec3 BRIGHTNESS = vec3(0.299, 0.587, 0.114);
const vec3 GLASS = vec3(0.34, 0.39, 0.43);
const vec3 METAL = vec3(0.92, 0.98, 1.04);

in vec3 v_place;
in vec2 v_spot;
flat in vec4 v_look;
flat in vec2 v_page;

out vec4 color;

void main() {
    vec2 step_x = dFdx(v_spot) / PAGE;
    vec2 step_y = dFdy(v_spot) / PAGE;
    vec3 spot = vec3(sharpen(v_spot) / PAGE, v_page.x);
    vec4 seen = textureGrad(u_colors, spot, step_x, step_y);

    if (seen.a < COVER_LEAST) discard;

    vec3 relief = textureGrad(u_reliefs, spot, step_x, step_y).rgb;
    vec2 lean = (relief.rg * 255.0 - 128.0) / 127.0;
    lean.x *= v_page.y;
    float ahead = sqrt(max(1.0 - dot(lean, lean), 0.0));
    vec3 upright = vec3(lean, ahead);
    vec3 lying = vec3(lean.x, ahead, -lean.y);
    vec3 normal = normalize(mix(upright, lying, step(0.5, v_look.w)));
    vec3 light = gather(v_place + vec3(0.0, 0.0, -LAMP_NEAR), normal, vec4(0.0), 0.55) * v_look.y;
    float dark = smoothstep(0.0, 0.02, relief.b) * clamp(-v_look.x, 0.0, 1.0);
    vec3 cold = mix(METAL, GLASS, smoothstep(0.04, 0.2, relief.b));
    vec3 body = mix(seen.rgb, dot(seen.rgb, BRIGHTNESS) * cold, dark);
    vec3 shown = body * light + seen.rgb * u_glow * relief.b * max(v_look.x, 0.0);
    color = finish(haze(shown / seen.a, v_place), seen.a);
}
