flat in vec2 v_crest;
layout(location = 0) out uvec4 above;
layout(location = 1) out uvec4 below;

const float breeze_steep = 0.04;
const float stir_steep = 0.0;
const float surge_high = 0.03;
const float surge_steep = 0.12;
const float seen_deep = 1.5;
const float swing_far = 1.0e3;
const float swing_steep = 0.9;
const vec4 still = vec4(0.0, 0.0, 0.0, 1.0);

uniform int u_bound_count;
uniform vec4 u_bound_sizes[bound_total];
uniform vec4 u_bound_spots[bound_total];
uniform vec4 u_bound_turns[bound_total];
uniform sampler2D u_crest;
uniform float u_glass;
uniform vec2 u_pixel;
uniform vec4 u_pond;

float tile_crest;
vec2 tile_drift;
vec2 tile_high;
vec2 tile_low;
float tile_nearest;
vec3 tile_ray;
float tile_spread;
bool tile_stirred;
float tile_surge;
float tile_swing;
bool tile_wet;

bool passes(vec3 start, vec3 ray, float round, vec3 size, vec4 turn, float wide) {
    if (round > 0.0) {
        vec3 aside = cross(start, ray);
        float reach = round + wide;

        return dot(start, ray) < reach && dot(aside, aside) < reach * reach;
    }

    vec3 way = turned_back(ray, turn);
    way = mix(way, vec3(1.0e-6), lessThan(abs(way), vec3(1.0e-6)));

    vec3 middle = -turned_back(start, turn) / way;
    vec3 reach = (size + wide) / abs(way);
    vec3 first = middle - reach;
    vec3 last = middle + reach;
    float far = min(min(last.x, last.y), last.z);

    return far > max(max(max(first.x, first.y), first.z), 0.0);
}

vec3 span_of(vec3 size, vec4 turn) {
    vec3 across = abs(turned(vec3(size.x, 0.0, 0.0), turn));
    vec3 up = abs(turned(vec3(0.0, size.y, 0.0), turn));

    return across + up + abs(turned(vec3(0.0, 0.0, size.z), turn));
}

uvec3 seen_by(vec3 spot, float round, vec3 size, vec4 turn) {
    const vec3 flipped = vec3(1.0, -1.0, 1.0);
    vec3 below = u_eye * flipped;
    float reach = round > 0.0 ? round : length(size);
    vec3 span = round > 0.0 ? size : span_of(size, turn);
    bool above = spot.y + span.y > -tile_crest;
    float wide = (distance(spot, u_eye) + reach) * tile_spread;
    uvec3 seen = uvec3(0u);

    if (above) seen.x = uint(passes(u_eye - spot, tile_ray, round, size, turn, wide));

    if (above && tile_wet) {
        float far = distance(spot, below) + reach;
        float drift = tile_swing * max(far - tile_nearest, 0.0) + 2.0 * tile_crest;
        wide = far * tile_spread + drift;
        seen.y = uint(passes(below - spot, tile_ray * flipped, round, size, turn, wide));
    }

    float deep = min(span.y - spot.y, seen_deep) + tile_crest;

    if (deep > 0.0 && tile_wet && spot.y + span.y > -seen_deep) {
        vec2 moved = spot.xz - tile_drift * deep;
        vec2 apart = span.xz + min(0.5 * tile_swing, 1.0) * deep + tile_crest;
        vec2 first = min(spot.xz, moved) - apart;
        vec2 last = max(spot.xz, moved) + apart;
        seen.z = uint(all(lessThan(first, tile_high)) && all(greaterThan(last, tile_low)));
    }

    return seen;
}

vec2 crest_at(vec2 low, vec2 high) {
    vec2 span = u_pond.zw - u_pond.xy;
    ivec2 first = ivec2(clamp((low - u_pond.xy) / span, 0.0, 0.9999) * crest_cells);
    ivec2 last = ivec2(clamp((high - u_pond.xy) / span, 0.0, 0.9999) * crest_cells);
    vec2 most = vec2(0.0);

    if (any(greaterThan(last - first, ivec2(5)))) return v_crest;

    for (int row = first.y; row <= last.y; row += 1) {
        for (int column = first.x; column <= last.x; column += 1) {
            most = max(most, texelFetch(u_crest, ivec2(column, row), 0).xy);
        }
    }

    return most;
}

void measure_tile(vec2 place) {
    vec2 wide = 0.5 * tile_size * u_pixel;
    vec2 middle = (2.0 * floor(place) + 1.0) * wide - 1.0;
    float highest = -1.0;
    float lowest = 1.0;
    float spread = 0.0;
    tile_high = vec2(-1.0e6);
    tile_low = vec2(1.0e6);
    tile_ray = ray_at(middle);

    for (int index = 0; index < 4; index += 1) {
        vec3 corner = ray_at(middle + wide * (vec2(index & 1, index >> 1) * 2.0 - 1.0));
        float reach = u_eye.y / max(-corner.y, 1.0e-4);
        vec2 spot = u_eye.xz + corner.xz * reach;
        vec2 apart = vec2(v_crest.x * length(corner.xz) / max(-corner.y, 1.0e-4) + 0.01);
        tile_low = min(tile_low, spot - apart);
        tile_high = max(tile_high, spot + apart);
        highest = max(highest, corner.y);
        lowest = min(lowest, corner.y);
        spread = max(spread, length(cross(corner, tile_ray)) / dot(corner, tile_ray));
    }

    vec2 crest = lowest < 0.0 ? crest_at(tile_low, tile_high) * 1.01 : vec2(0.0);
    float line = 2.0 * max(u_pixel.x * u_lens.x, u_pixel.y * u_lens.y);
    bool level = lowest < line && highest > -line;
    vec2 bent = 0.75 * tile_ray.xz;
    float steep = crest.y + breeze_steep;
    float tallest = tile_high.x - tile_low.x > 1.0e5 ? v_crest.x : crest.x;
    bool surging = tallest > surge_high || crest.y > surge_steep;
    tile_crest = crest.x + 0.001;
    tile_drift = bent / sqrt(1.0 - dot(bent, bent));
    tile_nearest = max(u_eye.y - v_crest.x, 0.0) / max(-lowest, 1.0e-4);
    tile_spread = spread * 1.01;
    tile_stirred = level || crest.y > stir_steep;
    tile_surge = surging ? tallest + 0.01 : 0.0;
    tile_swing = steep < swing_steep ? 2.0 * steep / (1.0 - steep * steep) : swing_far;
    tile_wet = lowest < 0.0;
}

void main() {
    measure_tile(gl_FragCoord.xy);

    uvec3 props = uvec3(0u);
    uvec3 rest = uvec3(0u);
    uvec3 stones = uvec3(0u);
    int fixtures = u_glass > 0.0 ? 2 : 1;
    int total = u_stone_count + u_ball_count + u_bound_count + fixtures;

    for (int index = 0; index < total; index += 1) {
        int ball = index - u_stone_count;
        int bound = ball - u_ball_count;
        int fixture = bound - u_bound_count;
        float round = 0.0;
        vec3 size;
        vec3 spot;
        vec4 turn = still;

        if (ball < 0) {
            vec4 place = u_stones[index];
            size = vec3(stone_half, stone_deep, stone_half);
            spot = vec3(place.x, stone_top - stone_deep + place.z, place.y);
            turn = u_stone_turns[index];
        } else if (bound < 0) {
            round = u_balls[ball].w;
            size = vec3(round);
            spot = u_balls[ball].xyz;
        } else if (fixture < 0) {
            size = u_bound_sizes[bound].xyz;
            spot = u_bound_spots[bound].xyz;
            turn = u_bound_turns[bound];
        } else if (fixture == 0) {
            size = vec3(plinth_half, plinth_tall, plinth_half);
            spot = vec3(glass_center.x, plinth_tall - plinth_deep - u_sunk, glass_center.z);
        } else {
            round = glass_radius + glass_near;
            size = vec3(round);
            spot = glass_center - vec3(0.0, u_sunk, 0.0);
        }

        uvec3 seen = seen_by(spot, round, size, turn);

        if (ball < 0) {
            stones |= seen << uint(index);
        } else if (bound < 0) {
            rest |= seen << uint(ball);
        } else if (fixture == 0) {
            rest |= seen * plinth_bit;
        } else if (fixture == 1) {
            rest |= seen * bowl_bit * uvec3(1u, 1u, 0u);
        } else if (u_bound_sizes[bound].w > 0.5) {
            rest.y |= seen.y * glow_bit;
        } else {
            props |= seen << uint(u_bound_spots[bound].w);
        }
    }

    above = uvec4(stones.x, rest.x, stones.y, rest.y);
    uint surge = uint(min(ceil(tile_surge * surge_parts), 65535.0));
    rest.z |= tile_stirred ? stir_bit : 0u;
    below = uvec4(stones.z, rest.z, props.x | (props.y << 16u), props.z | (surge << 16u));
}
