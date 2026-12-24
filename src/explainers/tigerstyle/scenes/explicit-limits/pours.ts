export const NEVER = 1000;

export interface Pour {
    readonly end: number;
    readonly from: number;
    readonly rate: number;
    readonly stop: number;
}

export const POURS: readonly Pour[] = Object.freeze([
    { end: 17, from: 1.7, rate: 1.35, stop: 12.6 },
    { end: 11.5, from: 2.7, rate: 1.25, stop: NEVER },
    { end: 2.9, from: 0.62, rate: 2.7, stop: NEVER },
]);
