in vec2 v_screen;
out vec4 color;

void main() {
    vec3 ray = ray_at(v_screen);
    vec3 spot = u_eye - ray * u_eye.y / min(ray.y, -1.0e-4);
    vec3 glow = ray.y < 0.0 ? prop_glow(spot, vec3(ray.x, -ray.y, ray.z), 60.0) : vec3(0.0);
    float middle = glow.y / max(glow.x, 1.0e-6);
    float wide = sqrt(max(glow.z / max(glow.x, 1.0e-6) - middle * middle, 0.0));

    color = vec4(glow.x, glow.y, glow.x * wide, 1.0);
}
