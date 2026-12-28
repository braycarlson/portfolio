const float COVER_LEAST = 0.02;

vec4 finish(vec3 shown, float cover) {
    return vec4(shown * cover, cover);
}
