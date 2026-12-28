import layout from './drummer.json';

export const KIT = Object.freeze(layout.kit);
export const PEDAL = Object.freeze(layout.pedal);
export const PINCH = Object.freeze(layout.pinch);
export const ROCKS = Object.freeze({ crash: 13, ride: 2 } as const);
