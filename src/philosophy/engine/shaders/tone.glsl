const float blur_bright = 12.0;
const float blur_least = 0.086;
const float tone_sharp = 0.2;

float tone_at(vec3 light) {
    float bright = dot(light, vec3(0.2126, 0.7152, 0.0722));

    return bright / (bright + tone_sharp);
}
