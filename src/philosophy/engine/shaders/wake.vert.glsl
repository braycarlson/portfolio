uniform vec4 u_pond;

out vec2 v_apart;
flat out int v_index;
out vec2 v_shore;

void main() {
    vec4 home = u_homes[gl_InstanceID];
    v_index = gl_InstanceID;
    v_apart = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0) * home.w;
    v_shore = (home.xy + v_apart - u_pond.xy) / (u_pond.zw - u_pond.xy);
    gl_Position = vec4(v_shore * 2.0 - 1.0, 0.0, 1.0);
}
