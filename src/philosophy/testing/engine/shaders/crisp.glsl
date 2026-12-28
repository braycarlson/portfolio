const float PAGE = 1024.0;

vec2 sharpen(vec2 spot) {
    vec2 wide = min(fwidth(spot), vec2(1.0));
    vec2 seam = floor(spot + 0.5);

    return seam + clamp((spot - seam) / max(wide, vec2(1e-4)), -0.5, 0.5);
}
