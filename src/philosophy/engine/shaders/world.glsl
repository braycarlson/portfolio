uniform vec4 u_balls[ball_total];
uniform vec4 u_ball_turns[ball_total];
uniform int u_ball_count;
uniform int u_first;
uniform float u_time;

float past_ball(vec3 from, vec3 to, vec4 ball, float source) {
    vec3 way = to - from;
    float share = dot(ball.xyz - from, way) / dot(way, way);

    if (share <= 0.0 || share >= 1.0) return 1.0;

    float soft = max(source * share, 0.006);

    return smoothstep(-soft, soft, distance(from + way * share, ball.xyz) - ball.w);
}

float past_balls(vec3 from, vec3 to, float source) {
    float open = 1.0;

    for (int index = u_first; index < u_ball_count; index += 1) {
        float clear = smoothstep(0.0, 2.4, distance(u_balls[index].xyz, glass_center));
        open *= mix(1.0, past_ball(from, to, u_balls[index], source), clear);
    }

    return open;
}

float leaning(float cosine, float spread) {
    float high = max(cosine + spread, 0.0);

    return cosine >= spread ? cosine : high * high / (4.0 * spread);
}

float hides(vec2 aside, float ahead, float size, vec2 spread) {
    float near = 1.0 / max(ahead, 0.01);
    aside *= near;
    size *= near;
    float off = length(aside);
    float broad = off > 0.0001 ? length(spread * aside) / off : spread.x;
    vec2 most = min(0.886 * size / spread, 1.0);

    return step(0.0, ahead)
        * most.x
        * most.y
        * (1.0 - smoothstep(abs(broad - size), broad + size, off));
}
