const float reach_least = 1.001;
const float wet_steps = 255.0;
const float wet_glossy = 1.0 / wet_steps;

uniform sampler2D u_reach;

bool is_reach_glossy(float mixed) {
    float steps = mixed * (wet_steps + 1.0);

    return steps >= 1.0 && steps < 2.0;
}

bool is_reach_wet(float mixed) {
    return mixed * (wet_steps + 1.0) >= 2.0;
}

float pack_reach(float reach, float wet) {
    return (floor(wet * wet_steps + 0.5) + 1.0 / (reach + reach_least)) / (wet_steps + 1.0);
}

vec2 unpack_reach(float mixed) {
    float steps = mixed * (wet_steps + 1.0);
    float wet = steps < 2.0 ? 0.0 : floor(steps) / wet_steps;

    return vec2(1.0 / fract(steps) - reach_least, wet);
}
