uniform vec4 u_stone_span;

const int plinth_index = 31;
const int nothing = 0;
const int water = 1;
const int wall = 2;
const int stone = 3;
const int ball = 4;
const int cube = 5;
const int broken = 6;
const int special = 7;
const int mirrored = 8;

float hit_far;
int hit_index;
int hit_kind;
vec3 hit_local;
float hit_look;
vec3 hit_normal;
vec3 skin_base;
vec3 skin_glow;
vec3 skin_normal;
float skin_sheen;
float skin_wet;

bool is_glossy(int kind) {
    return kind == ball || kind == cube;
}

vec3 face_of(vec3 ray, vec3 first) {
    return -sign(ray) * step(first.yzx, first.xyz) * step(first.zxy, first.xyz);
}

bool enter_box(vec3 from, vec3 ray, vec3 size, out float near, out float far, out vec3 normal) {
    vec3 inverse = 1.0 / ray;
    vec3 middle = -inverse * from;
    vec3 reach = abs(inverse) * size;
    vec3 first = middle - reach;
    vec3 last = middle + reach;
    near = max(max(first.x, first.y), first.z);
    far = min(min(last.x, last.y), last.z);
    normal = face_of(ray, first);

    return near < far && far > 0.0;
}

vec3 soften_box(vec3 normal, vec3 local, vec3 size, float width) {
    vec3 left = size - abs(local);

    vec3 lean = (1.0 - smoothstep(vec3(0.0), vec3(width), left))
        * sign(local)
        * (1.0 - abs(normal));

    return normalize(normal + lean * 0.85);
}

bool meets(vec3 start, vec3 ray, float reach, float limit) {
    float along = -dot(start, ray);
    float inside = reach * reach - dot(start, start) + along * along;

    if (inside <= 0.0) return false;

    inside = sqrt(inside);

    return along + inside > 0.0 && along - inside < limit;
}

void take_hit(float far, int index, int kind, vec3 local, float look, vec3 normal) {
    hit_far = far;
    hit_index = index;
    hit_kind = kind;
    hit_local = local;
    hit_look = look;
    hit_normal = normal;
}

void hit_plinth(vec3 from, vec3 ray) {
    vec3 size = vec3(plinth_half, plinth_tall, plinth_half);
    vec3 start = from - vec3(glass_center.x, plinth_tall - plinth_deep - u_sunk, glass_center.z);
    float near;
    float far;
    vec3 normal;

    if (enter_box(start, ray, size, near, far, normal) && near > 0.0 && near < hit_far) {
        vec3 spot = start + ray * near;
        take_hit(near, plinth_index, wall, spot, 0.0, soften_box(normal, spot, size, 0.03));
    }
}

void hit_stones(vec3 from, vec3 ray, uint bits) {
    const vec3 size = vec3(stone_half, stone_deep, stone_half);
    float near;
    float far;
    vec3 normal;

    for (int guard = u_first; guard < stone_total; guard += 1) {
        if (bits == 0u) break;

        int index = lowest_of(bits);
        bits &= bits - 1u;
        vec4 place = u_stones[index];
        vec3 apart = from - vec3(place.x, stone_top - stone_deep + place.z, place.y);

        if (!meets(apart, ray, stone_reach, hit_far)) continue;

        vec4 turn = u_stone_turns[index];
        vec3 own = turned_back(apart, turn);
        vec3 way = turned_back(ray, turn);

        if (enter_box(own, way, size, near, far, normal) && near > 0.0 && near < hit_far) {
            hit_far = near;
            hit_index = index;
            hit_kind = stone;
        }
    }
}

void hit_balls(vec3 from, vec3 ray, uint bits) {
    for (int guard = u_first; guard < ball_total; guard += 1) {
        if (bits == 0u) break;

        int index = lowest_of(bits);
        bits &= bits - 1u;
        vec3 start = from - u_balls[index].xyz;
        float size = u_balls[index].w;
        float middle = dot(start, ray);
        float inner = middle * middle - dot(start, start) + size * size;

        if (inner < 0.0) continue;

        float near = -middle - sqrt(inner);

        if (near > 0.0 && near < hit_far) {
            hit_far = near;
            hit_index = index;
            hit_kind = ball;
        }
    }
}

void hit_water(vec3 from, vec3 ray, float surge) {
    vec3 met = reach_water(from, ray, hit_far, surge);

    if (met.x < hit_far) {
        hit_far = met.x;
        hit_kind = water;
        hit_local = met;
    }
}

void settle_hit(vec3 from, vec3 ray) {
    if (hit_kind == stone) {
        const vec3 size = vec3(stone_half, stone_deep, stone_half);
        vec4 place = u_stones[hit_index];
        vec4 turn = u_stone_turns[hit_index];
        vec3 own = turned_back(from - vec3(place.x, stone_top - stone_deep + place.z, place.y), turn);
        vec3 way = turned_back(ray, turn);
        vec3 inverse = 1.0 / way;
        vec3 first = -inverse * own - abs(inverse) * size;
        hit_local = own + way * hit_far;
        hit_look = place.w;
        hit_normal = turned(soften_box(face_of(way, first), hit_local, size, 0.03), turn);
    } else if (hit_kind == ball) {
        hit_local = from + ray * hit_far - u_balls[hit_index].xyz;
        hit_normal = hit_local / u_balls[hit_index].w;
    }
}
