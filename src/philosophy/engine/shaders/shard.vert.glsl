layout(location = 0) in vec4 a_home;
layout(location = 1) in vec4 a_spot;
layout(location = 2) in vec4 a_turn;

uniform float u_flip;

out vec3 v_home;
out vec3 v_spot;
flat out int v_index;
flat out vec4 v_turn;
flat out float v_warm;

void main() {
    int ring = gl_VertexID / 32;
    int step = gl_VertexID % 32;
    float outward = (float(ring) + float(step & 1)) / 3.0;
    float turn = float(step >> 1) / 15.0 * 6.2831853;
    float spread = a_home.w * outward;
    vec3 middle = a_home.xyz;

    vec3 side = normalize(
        cross(middle, abs(middle.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))
    );

    vec3 rise = cross(side, middle);

    vec3 home = normalize(
        middle * cos(spread) + (side * cos(turn) + rise * sin(turn)) * sin(spread)
    );

    vec3 spot = a_spot.xyz + turned((home - middle) * glass_radius, a_turn);

    v_home = home;
    v_index = gl_InstanceID;
    v_spot = spot;
    v_turn = a_turn;
    v_warm = a_spot.w;

    if (u_flip > 0.5) spot.y = -spot.y;

    gl_Position = project(spot);
}
