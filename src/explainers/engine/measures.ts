export const BALL_SIZE = 0.93;
export const CUBE_SIZE = 0.86;
export const GRAVITY = 30;

export const MEASURES = Object.freeze({
    ball_total: 24,
    flight_top: 5.35,
    glass_center: Object.freeze([20.4, 2.1, 0] as const),
    glass_radius: 1.045,
    glass_thick: 0.045,
    plinth_half: 0.5,
    stone_deep: 0.13,
    stone_half: 0.55,
    stone_reach: 0.8,
    stone_roam: 0.95,
    stone_top: 0.13,
    stone_total: 32,
});

export const POND = Object.freeze({
    cells: Object.freeze([640, 360] as const),
    span: Object.freeze([-13, -11.8125, 29, 11.8125] as const),
});

export const STONE_STRIDE = 1.7;
