out vec4 color;

uniform sampler2D u_fog;

void main() {
    ivec2 here = ivec2(gl_FragCoord.xy);
    ivec2 last = textureSize(u_fog, 0) - 1;
    float limit = texelFetch(u_fog, here, 0).a;
    vec3 total = vec3(0.0);
    float weight = 0.0;

    for (int row = -2; row <= 2; row += 1) {
        for (int column = -2; column <= 2; column += 1) {
            vec4 tap = texelFetch(u_fog, clamp(here + ivec2(column, row), ivec2(0), last), 0);

            float share = (abs(row) == 2 ? 0.5 : 1.0)
                * (abs(column) == 2 ? 0.5 : 1.0)
                * exp(-abs(tap.a - limit) / (0.04 * limit + 0.05));

            total += tap.rgb * share;
            weight += share;
        }
    }

    color = vec4(total / weight, limit);
}
