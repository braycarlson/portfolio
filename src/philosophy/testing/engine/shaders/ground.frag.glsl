const float COARSE = 4.0;
const float CURTAIN_LEVEL = 2.0;
const float DASH = 26.0;
const vec2 STONE = vec2(88.0, 15.0);
const vec3 STONE_DARK = vec3(0.050, 0.036, 0.032);
const vec3 STONE_PALE = vec3(0.330, 0.235, 0.170);
const float TOUCH = 0.88;

uniform vec2 u_calm;
uniform sampler2D u_curtain;
uniform sampler2D u_ground;
uniform sampler2D u_ground_relief;
uniform sampler2D u_shades;
uniform vec3 u_deep;
uniform vec4 u_far;
uniform mat4 u_view;
uniform vec4 u_hang;
uniform vec2 u_ground_size;
uniform float u_lane;
uniform vec2 u_slant;

in vec3 v_place;

out vec4 color;

vec4 shade_softly(vec2 cell) {
    vec4 seat = u_view * vec4(cell.x + 0.5, 0.0, cell.y + 0.5 / u_ground_slant, 1.0);
    vec2 around = 1.5 / vec2(textureSize(u_shades, 0));
    vec2 here = seat.xy / seat.w * 0.5 + 0.5;
    vec4 shades = texture(u_shades, here + around * vec2(-1.0, -0.4));
    shades += texture(u_shades, here + around * vec2(0.4, -1.0));
    shades += texture(u_shades, here + around * vec2(1.0, 0.4));
    shades += texture(u_shades, here + around * vec2(-0.4, 1.0));

    return shades * 0.25;
}

vec3 mirror_far(vec3 place, float shift) {
    vec3 way = place - u_eye;
    float far = (u_hang.z - place.z) / way.z;
    float x = place.x + way.x * far + shift;
    float y = -way.y * far * u_slant.x;
    vec2 spot = vec2((x + u_way) / u_hang.w + u_hang.x * 0.5, u_hang.y - u_far.w - y / u_hang.w);

    return textureLod(u_curtain, vec2(spot.x, max(spot.y, 0.5)) / u_hang.xy, CURTAIN_LEVEL).rgb * u_far.rgb;
}

vec3 mirror_lamps(vec3 place, vec2 cell) {
    vec3 light = vec3(0.0);
    float broken = step(draw_lot(vec2(cell.y, floor(u_time * 5.0))), 0.72);

    for (int i = 0; i < LAMPS; i += 1) {
        vec3 lamp = u_lamps[i].xyz;
        float high = lamp.y + u_water_look.w;
        vec3 way = vec3(lamp.x, -u_water_look.w - high, lamp.z) - u_eye;
        vec3 spot = u_eye + way * ((u_eye.y + u_water_look.w) / max(u_eye.y + u_water_look.w + high, 1.0));
        vec2 off = place.xz - spot.xz;
        float across = off.x + ripple(cell.y) * 3.0;
        float wide = 5.0 + abs(off.y) * 0.05;
        light += u_lamp_tints[i] * broken * exp(-across * across / (wide * wide) - off.y * off.y / 26000.0);
    }

    return light;
}

vec3 show_wall(vec3 place) {
    float side = sign(place.x - u_water.z);
    float far = (u_water.z + side * u_water.w - u_eye.x) / (place.x - u_eye.x);
    vec3 spot = u_eye + (place - u_eye) * far;
    float row = floor(-spot.y / STONE.y);
    vec2 cell = vec2(floor(spot.z * u_ground_slant) / u_ground_slant / STONE.x + row * 0.5, row);
    float joint = max(step(fract(cell.x), 0.05), step(fract(-spot.y / STONE.y), 0.16));
    float lot = draw_lot(vec2(floor(cell.x), row));
    vec3 seen = mix(STONE_PALE * mix(0.72, 1.2, lot), STONE_DARK, joint);
    vec3 light = gather(spot, vec3(-side, 0.0, 0.0), vec4(0.0), 0.25);

    return seen * light * mix(1.0, 0.42, clamp(-spot.y / u_water_look.w, 0.0, 1.0));
}

vec3 show_water(vec3 place, float depth) {
    vec2 cell = floor(vec2(place.x + u_way, place.z * u_ground_slant));
    float shift = ripple(cell.y);
    float drift = cell.x + u_time * mix(-7.0, 7.0, draw_lot(vec2(cell.y, 3.0)));
    float part = floor(drift / DASH);
    float lot = draw_lot(vec2(part, cell.y));
    float dash = step(lot, 0.13) * step(fract(drift / DASH), 0.12 + lot * 3.2);
    float beat = 0.5 + 0.5 * sin(u_time * 1.7 + lot * 480.0);
    float edge = depth * u_ground_slant;
    vec3 seen = mix(u_deep, mirror_far(place, shift * 4.0), 0.62);
    seen *= mix(0.45, 1.0, smoothstep(1.0, 13.0, edge + shift));
    seen += (u_deep * 1.5 + 0.10) * dash * beat * u_water_look.x;
    seen += (u_deep + 0.05) * u_water_look.x * step(edge, 2.0 + step(1.0, shift));

    return seen + mirror_lamps(place, cell) * 0.55;
}

void main() {
    vec2 cell = vec2(floor(v_place.x + u_way) - u_way, floor(v_place.z * u_ground_slant) / u_ground_slant);
    float depth = find_water(cell);
    float share = show_share(v_place, gl_FragCoord.z);
    sit(gl_FragCoord.z);

    if (share <= 0.0) discard;

    if (depth > 0.0) {
        vec3 place = sink(v_place);
        vec4 seat = u_view * vec4(place, 1.0);
        float under = find_water(place.xz);
        vec3 water = under > 0.0 ? show_water(place, under) : show_wall(place);
        color = vec4(haze(water, place) * share, share);
        sit(seat.z / seat.w * 0.5 + 0.5);

        return;
    }

    vec2 spot = vec2(v_place.x + u_way, v_place.z * u_ground_slant - u_lane) + u_ground_size * 0.5;
    vec2 step_x = dFdx(spot) / u_ground_size;
    vec2 step_y = dFdy(spot) / u_ground_size;
    vec2 at = sharpen(spot) / u_ground_size;
    vec3 seen = mix(textureLod(u_ground, at, COARSE).rgb, textureGrad(u_ground, at, step_x, step_y).rgb, u_calm.x);
    seen = mix(vec3(dot(seen, vec3(0.2126, 0.7152, 0.0722))), seen, u_calm.y);
    vec2 lean = (textureGrad(u_ground_relief, at, step_x, step_y).rg * 255.0 - 128.0) / 127.0;
    float ahead = sqrt(max(1.0 - dot(lean, lean), 0.0));
    vec3 normal = normalize(vec3(lean.x, ahead, -lean.y));
    vec4 shades = shade_softly(cell);
    vec3 light = gather(v_place, normal, vec4(shades.rgb, 0.0), 0.25);
    light *= 1.0 - TOUCH * shades.a;
    light *= mix(0.30, 1.0, step(4.0, -depth * u_ground_slant));
    color = vec4(haze(seen * light, v_place) * share, share);
}
