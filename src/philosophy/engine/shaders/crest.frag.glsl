out vec4 color;

const float near_seen = 0.0005;
const float near_steep = 0.13;

uniform sampler2D u_source;

void main() {
    ivec2 last = textureSize(u_source, 0) - 1;
    ivec2 corner = ivec2(gl_FragCoord.xy) * crest_total;
    vec2 most = vec2(0.0);

    for (int row = -1; row <= crest_total; row += 1) {
        for (int column = -1; column <= crest_total; column += 1) {
            ivec2 place = clamp(corner + ivec2(column, row), ivec2(0), last);
            vec4 wave = texelFetch(u_source, place, 0);
            float near = wave.w > near_seen ? clamp(8.0 * wave.w, near_steep, 1.0) : 0.0;
            most = max(most, vec2(abs(wave.x) + wave.w, max(length(wave.yz), near)));
        }
    }

    color = vec4(most, 0.0, 0.0);
}
