const vec3 key_ray = vec3(-0.462, 0.655, 0.598);
const vec3 key_rise = vec3(0.4005, 0.7557, -0.5183);
const vec3 key_side = vec3(0.7913, 0.0, 0.6114);
const vec2 key_half = vec2(0.24, 0.46);
const float key_power = 0.78;
const float key_bright = key_power * 8.2;
const float lamp_power = 14.0;
const float rim_bright = 34.0;
const vec3 cold_light = vec3(0.66, 0.80, 1.0);
const vec3 warm_light = vec3(1.0, 0.78, 0.50);
const float haze_dense = 0.0045;

uniform float u_lamp;
uniform float u_sunk;
