import { assert } from '@/assert';
import type { Sprite } from '../engine/moment';
import { find_thing } from '../engine/sheets';

const AHEAD = 120;
const DEEP = -56;
const HINGE = 138.5;
const PIER = 174;
const PIER_DEEP = -70;
const PIER_LOW = -70;
const PICTURES = 14;
const PIVOT = -33;

export const DECK = Object.freeze([-166, 166] as const);

export type Side = 'left' | 'right';

export function raise(side: Side, share: number, low = 0): Sprite[] {
    assert(share >= 0, 'the raised share of the bridge half is negative');
    assert(share <= 1, 'the raised share of the bridge half is greater than 1');
    assert(low >= 0, 'the downward offset of the bridge half is negative');

    const sign = side === 'left' ? -1 : 1;
    const down = Math.round(low);
    const picture = Math.round(share * PICTURES);

    return [
        {
            cast: 0,
            frame: find_thing('props', `pier-${side}`),
            place: [PIER * sign, PIER_LOW - down, PIER_DEEP],
            sheet: 'props',
        },
        {
            cast: 0,
            flip: side === 'right',
            frame: find_thing('bridge', `half-${picture}`),
            place: [HINGE * sign, PIVOT - down, DEEP],
            sheet: 'bridge',
        },
        {
            ahead: AHEAD,
            cast: 0,
            flip: side === 'right',
            frame: find_thing('bridge', `front-${picture}`),
            place: [HINGE * sign, PIVOT - down, DEEP],
            sheet: 'bridge',
        },
    ];
}
