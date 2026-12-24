uniform vec4 u_looks[ring_total];
uniform vec4 u_places[ring_total];
uniform vec4 u_pond;

out vec2 v_apart;
flat out vec4 v_look;
flat out vec4 v_place;
out vec2 v_shore;

void main() {
    v_look = u_looks[gl_InstanceID];
    v_place = u_places[gl_InstanceID];
    v_look.w = mix(5.5 + 0.55 * v_look.x, 4.0 + 0.32 * v_look.x, v_look.y);
    v_apart = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * v_look.w;
    v_shore = (v_place.xy + v_apart * v_place.z - u_pond.xy) / (u_pond.zw - u_pond.xy);
    gl_Position = vec4(v_shore * 2.0 - 1.0, 0.0, 1.0);
}
