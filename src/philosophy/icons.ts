export const ICONS = Object.freeze({
    close: 'M5.5 5.5l13 13M18.5 5.5l-13 13',
    pause: 'M9 5.75v12.5M15 5.75v12.5',
    play: 'M8 5.5 18.5 12 8 18.5z',
    replay: 'M5 12a7 7 0 1 0 2.75-5.56L5 8.75M5 4.5v4.25h4.25',
    scenes: 'M3.5 6h1M9 6h11.5M3.5 12h1M9 12h11.5M3.5 18h1M9 18h11.5',
    sound_off: 'M2.5 9.25v5.5H6l5.5 4.75v-15L6 9.25zM16.5 9.5l5 5M21.5 9.5l-5 5',
    sound_on: 'M2.5 9.25v5.5H6l5.5 4.75v-15L6 9.25zM15.25 9a4.25 4.25 0 0 1 0 6'
        + 'M18 6.25a8.13 8.13 0 0 1 0 11.5',
});

export type Icon = keyof typeof ICONS;
