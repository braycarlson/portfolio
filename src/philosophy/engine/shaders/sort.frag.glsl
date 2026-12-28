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

struct Body {
    float round;
    vec3 size;
    vec3 spot;
    vec4 turn;
};

struct Tile {
    float crest;
    vec2 drift;
    vec2 high;
    vec2 low;
    float nearest;
    vec3 ray;
    float spread;
    bool stirred;
    float surge;
    float swing;
    bool wet;
};

bool passes(vec3 from, vec3 ray, Body body, float wide) {
    vec3 start = from - body.spot;

    if (body.round > 0.0) {
        float along = dot(start, ray);
        float reach = body.round + wide;

        return along < reach && dot(start, start) - along * along < reach * reach;
    }

    vec3 way = turned_back(ray, body.turn);
    way = mix(way, vec3(1.0e-6), lessThan(abs(way), vec3(1.0e-6)));

    vec3 middle = -turned_back(start, body.turn) / way;
    vec3 reach = (body.size + wide) / abs(way);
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

uvec3 seen_by(Tile tile, Body body) {
    const vec3 flipped = vec3(1.0, -1.0, 1.0);
    vec3 below = u_eye * flipped;
    float reach = body.round > 0.0 ? body.round : length(body.size);
    vec3 span = body.round > 0.0 ? body.size : span_of(body.size, body.turn);
    bool above = body.spot.y + span.y > -tile.crest;
    float wide = (distance(body.spot, u_eye) + reach) * tile.spread;
    uvec3 seen = uvec3(0u);

    if (above) seen.x = uint(passes(u_eye, tile.ray, body, wide));

    if (above && tile.wet) {
        float far = distance(body.spot, below) + reach;
        float drift = tile.swing * max(far - tile.nearest, 0.0) + 2.0 * tile.crest;
        seen.y = uint(passes(below, tile.ray * flipped, body, far * tile.spread + drift));
    }

    float deep = min(span.y - body.spot.y, seen_deep) + tile.crest;

    if (deep > 0.0 && tile.wet && body.spot.y + span.y > -seen_deep) {
        vec2 moved = body.spot.xz - tile.drift * deep;
        vec2 apart = span.xz + min(0.5 * tile.swing, 1.0) * deep + tile.crest;
        vec2 first = min(body.spot.xz, moved) - apart;
        vec2 last = max(body.spot.xz, moved) + apart;
        seen.z = uint(all(lessThan(first, tile.high)) && all(greaterThan(last, tile.low)));
    }

    return seen;
}

vec2 crest_at(vec2 low, vec2 high) {
    vec2 size = vec2(textureSize(u_crest, 0));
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

Tile tile_at(vec2 place) {
    vec2 wide = 0.5 * tile_size * u_pixel;
    vec2 middle = (2.0 * floor(place) + 1.0) * wide - 1.0;
    vec3 ray = ray_at(middle);
    float highest = -1.0;
    float lowest = 1.0;
    float spread = 0.0;
    vec2 low = vec2(1.0e6);
    vec2 high = vec2(-1.0e6);

    for (int index = 0; index < 4; index += 1) {
        vec3 corner = ray_at(middle + wide * (vec2(index & 1, index >> 1) * 2.0 - 1.0));
        float reach = u_eye.y / max(-corner.y, 1.0e-4);
        vec2 spot = u_eye.xz + corner.xz * reach;
        vec2 apart = vec2(v_crest.x * length(corner.xz) / max(-corner.y, 1.0e-4) + 0.01);
        low = min(low, spot - apart);
        high = max(high, spot + apart);
        highest = max(highest, corner.y);
        lowest = min(lowest, corner.y);
        spread = max(spread, length(cross(corner, ray)) / dot(corner, ray));
    }

    vec2 crest = lowest < 0.0 ? crest_at(low, high) * 1.01 : vec2(0.0);
    float line = 2.0 * max(u_pixel.x * u_lens.x, u_pixel.y * u_lens.y);
    bool level = lowest < line && highest > -line;
    vec2 bent = 0.75 * ray.xz;
    float steep = crest.y + breeze_steep;
    float tallest = high.x - low.x > 1.0e5 ? v_crest.x : crest.x;

    return Tile(
        crest.x + 0.001,
        bent / sqrt(1.0 - dot(bent, bent)),
        high,
        low,
        max(u_eye.y - v_crest.x, 0.0) / max(-lowest, 1.0e-4),
        ray,
        spread * 1.01,
        level || crest.y > stir_steep,
        tallest > surge_high || crest.y > surge_steep ? tallest + 0.01 : 0.0,
        steep < swing_steep ? 2.0 * steep / (1.0 - steep * steep) : swing_far,
        lowest < 0.0
    );
}

Body stone_at(int index) {
    vec4 place = u_stones[index];
    vec3 spot = vec3(place.x, stone_top - stone_deep + place.z, place.y);

    return Body(0.0, vec3(stone_half, stone_deep, stone_half), spot, u_stone_turns[index]);
}

Body fixture_at(int index) {
    if (index == 0) {
        vec3 foot = vec3(glass_center.x, plinth_tall - plinth_deep - u_sunk, glass_center.z);

        return Body(0.0, vec3(plinth_half, plinth_tall, plinth_half), foot, still);
    }

    float round = glass_radius + glass_near;

    return Body(round, vec3(round), glass_center - vec3(0.0, u_sunk, 0.0), still);
}

void main() {
    Tile tile = tile_at(gl_FragCoord.xy);
    uvec3 props = uvec3(0u);
    uvec3 rest = uvec3(0u);
    uvec3 stones = uvec3(0u);
    int fixtures = u_glass > 0.0 ? 2 : 1;
    int total = u_stone_count + u_ball_count + u_bound_count + fixtures;

    for (int index = 0; index < total; index += 1) {
        int ball = index - u_stone_count;
        int bound = ball - u_ball_count;
        int fixture = bound - u_bound_count;
        Body body;

        if (ball < 0) {
            body = stone_at(index);
        } else if (bound < 0) {
            vec4 marble = u_balls[ball];
            body = Body(marble.w, vec3(marble.w), marble.xyz, still);
        } else if (fixture < 0) {
            body = Body(0.0, u_bound_sizes[bound].xyz, u_bound_spots[bound].xyz, u_bound_turns[bound]);
        } else {
            body = fixture_at(fixture);
        }

        uvec3 seen = seen_by(tile, body);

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
    uint surge = uint(min(ceil(tile.surge * surge_parts), 65535.0));
    rest.z |= tile.stirred ? stir_bit : 0u;
    below = uvec4(stones.z, rest.z, props.x | (props.y << 16u), props.z | (surge << 16u));
}
