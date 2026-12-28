const float reach_least = 1.001;
const float wet_steps = 255.0;

uniform sampler2D u_reach;

float pack_reach(float reach, float wet) {
    return (floor(wet * wet_steps + 0.5) + 1.0 / (reach + reach_least)) / (wet_steps + 1.0);
}

vec2 unpack_reach(float mixed) {
    float steps = mixed * (wet_steps + 1.0);

    return vec2(1.0 / fract(steps) - reach_least, floor(steps) / wet_steps);
}
