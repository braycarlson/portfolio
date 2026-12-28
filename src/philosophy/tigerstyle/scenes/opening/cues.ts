import { bed, effect, music } from '../../sound/cue';
import { LAMP, LOOP } from './scene';
import { STRIKE } from './smoker';
import address from './sound.webm?url';
import table from './sound.json';
import type { Program } from '../../sound/sound';

const BALLAD = LOOP * 4;

export const PROGRAM: Program = Object.freeze({
    sheet: [[
        bed('air'),
        bed('murmur', { rise: { clock: 'started', from: LAMP, to: 12 } }),
        effect('match', { from: STRIKE }),
        effect('draw-1', { from: 2.2 }),
        effect('draw-2', { from: 2.76 }),
        effect('shake', { from: 3.47 }),
        effect('lamp', { from: LAMP }),
        effect('paint-1', { from: 4.9 }),
        effect('paint-2', { from: 5.4 }),
        effect('breath', { clips: ['breath-1', 'breath-2'], every: LOOP, from: LAMP }),
        effect('inhale', {
            clips: ['draw-1', 'draw-2'],
            every: LOOP,
            from: LAMP + LOOP - 1.9,
            level: 0.7,
        }),
        music('ballad', {
            clips: ['ballad-1', 'ballad-2'],
            every: BALLAD,
            from: LAMP + 0.15,
            rise: { clock: 'started', from: LAMP, least: 0.45, to: 11 },
        }),
    ]],
    source: { address, table },
});
