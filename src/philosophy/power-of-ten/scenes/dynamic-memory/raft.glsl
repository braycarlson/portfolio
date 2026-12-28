uniform vec4 u_raft;
uniform mat3 u_raft_basis;

const float plank_wide = 2.0 * raft_half.z / 6.0;

vec2 seat_near(vec2 spot) {
    return seat_stride
        * vec2(clamp(round(spot.x / seat_stride), -1.0, 1.0), spot.y < 0.0 ? -0.5 : 0.5);
}

void hit_props(vec3 from, vec3 ray, uint seen, inout Hit hit) {
    if (u_raft.y < -2.0) return;

    vec3 start = (from - u_raft.xyz) * u_raft_basis;
    vec3 way = ray * u_raft_basis;
    float near;
    float far;
    vec3 normal;

    if (!enter_box(start, way, raft_half, near, far, normal) || near <= 0.0 || near > hit.far) return;

    vec3 spot = start + way * near;
    vec3 lean = soften_box(normal, spot, raft_half, 0.05);
    float look = 1.0;

    if (normal.y > 0.5) {
        vec2 aside = spot.xz - seat_near(spot.xz);
        float inside = u_raft.w * u_raft.w - dot(aside, aside);

        if (inside > 0.0) {
            float a = max(dot(way.xz, way.xz), 1.0e-9);
            float b = dot(aside, way.xz);
            float reach = (sqrt(b * b + a * inside) - b) / a;
            spot += way * reach;
            near += reach;

            if (spot.y < -raft_half.y || near > hit.far) return;

            aside += way.xz * reach;
            lean = vec3(-aside.x, 0.0, -aside.y) / u_raft.w;
            look = 0.25 + 0.75 * smoothstep(-raft_half.y, raft_half.y, spot.y);
        } else {
            float lip = 1.0 - smoothstep(0.0, 0.05, length(aside) - u_raft.w);

            lean = normalize(
                lean - vec3(aside.x, 0.0, aside.y) / length(aside) * lip * step(0.01, u_raft.w)
            );
        }
    }

    hit = Hit(near, 0, special, spot, look, u_raft_basis * lean);
}

void prop_skin(Hit hit, float footprint, inout Skin skin) {
    vec3 spot = hit.local;
    float plank = floor((spot.z + raft_half.z) / plank_wide);
    float across = fract((spot.z + raft_half.z) / plank_wide) - 0.5;
    float seam = (0.5 - abs(across)) * plank_wide;
    float close = 1.0 - smoothstep(0.012, 0.06, footprint);
    vec3 home = spot + vec3(plank * 5.3, plank * 2.1, 0.0);
    float streak = swell(home * vec3(0.8, 7.0, 9.0));
    float grain = mix(0.5, swell(home * vec3(2.2, 26.0, 34.0) + 7.0), close);
    float knot = smoothstep(0.80, 0.95, swell(home * vec3(1.5, 3.0, 4.0) + 13.0));

    float tone = 0.62
        + 0.30 * swell(vec3(plank * 7.7, 1.0, 2.0))
        + 0.34 * streak
        + 0.34 * (grain - 0.5)
        - 0.28 * knot;

    float gap = smoothstep(0.010, 0.026 + footprint, seam);
    float top = step(0.5, abs(dot(hit.normal, u_raft_basis[1])));
    float height = dot(u_raft_basis * spot, vec3(0.0, 1.0, 0.0)) + u_raft.y;
    float damp = 1.0 - smoothstep(0.02, 0.16 + 0.12 * streak, height);
    float bevel = (1.0 - smoothstep(0.0, 0.07, seam)) * sign(across) * top;
    skin.wet = 0.9 * damp;

    skin.normal = normalize(
        skin.normal + u_raft_basis[2] * (bevel * 0.45 + (grain - 0.5) * 0.10 * close)
    );

    skin.base = vec3(0.215, 0.168, 0.124)
        * tone
        * mix(0.16, 1.0, gap)
        * mix(1.0, 0.45, damp)
        * hit.look;
}

float crowd_past(vec3 spot) {
    vec3 own = (spot - u_raft.xyz) * u_raft_basis;
    vec3 beyond = max(abs(own) - raft_half, 0.0);

    return own.y > raft_half.y - 0.02 ? 1.0 : 1.0 - 0.4 * exp(-length(beyond) * 2.0);
}
