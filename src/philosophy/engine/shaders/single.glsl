void main() {
    float blur;
    float reach;
    float wet;
    vec3 light = look_at(gl_FragCoord.xy * u_pixel - 1.0, blur, reach, wet);

    color = vec4(abs(blur) > blur_least ? min(light, vec3(blur_bright)) : light, blur);
    gl_FragDepth = pack_reach(reach, wet);
}
