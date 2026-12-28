const float CLEARANCE = 14.0;

uniform sampler2D u_far_depth;
uniform vec4 u_band;
uniform vec2 u_pixel;

float show_share(vec3 place, float deep) {
    float back = smoothstep(u_band.x, u_band.y, place.z);
    float front = 1.0 - smoothstep(u_band.z, u_band.w, place.z);
    float other = measure(texture(u_far_depth, gl_FragCoord.xy * u_pixel).r);
    float own = measure(deep);

    return other < own - CLEARANCE ? 0.0 : back * front;
}

void sit(float deep) {
    gl_FragDepth = deep;
}
