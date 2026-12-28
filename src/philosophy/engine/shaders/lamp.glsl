float lamp_reach(vec3 spot, float source) {
    vec3 toward = glass_center - spot;

    return past_balls(spot, glass_center, source)
        * lamp_past(spot, glass_center, source)
        / (1.0 + dot(toward, toward));
}
