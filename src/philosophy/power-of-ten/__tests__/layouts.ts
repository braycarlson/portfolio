import { assert } from '@/assert';
import type { Box, Layout } from '@/philosophy/engine/framing';

export interface PageBoxes {
    readonly bar: Box;
    readonly controls: Box;
    readonly header: Box;
    readonly height: number;
    readonly script: Box;
    readonly width: number;
}

const LARGE_SCREEN: PageBoxes = Object.freeze({
    bar: { bottom: 94, left: 2316, right: 2478, top: 40 },
    controls: { bottom: 1397, left: 101, right: 703, top: 1326 },
    header: { bottom: 339, left: 99, right: 926, top: 72 },
    height: 1440,
    script: { bottom: 1307, left: 1434, right: 2459, top: 1112 },
    width: 2560,
});

const MAXIMIZED_WINDOW: PageBoxes = Object.freeze({
    bar: { bottom: 73, left: 1727, right: 1860, top: 28 },
    controls: { bottom: 935, left: 73, right: 538, top: 883 },
    header: { bottom: 238, left: 71, right: 650, top: 48 },
    height: 963,
    script: { bottom: 871, left: 1078, right: 1847, top: 730 },
    width: 1920,
});

export const LAPTOP: PageBoxes = Object.freeze({
    bar: { bottom: 71, left: 1266, right: 1399, top: 27 },
    controls: { bottom: 873, left: 57, right: 474, top: 829 },
    header: { bottom: 210, left: 55, right: 561, top: 45 },
    height: 900,
    script: { bottom: 817, left: 806, right: 1383, top: 704 },
    width: 1440,
});

const SMALL_LAPTOP: PageBoxes = Object.freeze({
    bar: { bottom: 68, left: 1195, right: 1328, top: 23 },
    controls: { bottom: 745, left: 54, right: 466, top: 700 },
    header: { bottom: 195, left: 53, right: 558, top: 38 },
    height: 768,
    script: { bottom: 691, left: 764, right: 1312, top: 583 },
    width: 1366,
});

const MONITOR_OLD: PageBoxes = Object.freeze({
    bar: { bottom: 68, left: 867, right: 1000, top: 23 },
    controls: { bottom: 745, left: 40, right: 428, top: 700 },
    header: { bottom: 190, left: 39, right: 544, top: 38 },
    height: 768,
    script: { bottom: 691, left: 573, right: 984, top: 601 },
    width: 1024,
});

const VERY_WIDE_SCREEN: PageBoxes = Object.freeze({
    bar: { bottom: 94, left: 3161, right: 3323, top: 40 },
    controls: { bottom: 1397, left: 112, right: 760, top: 1319 },
    header: { bottom: 367, left: 108, right: 1033, top: 71 },
    height: 1440,
    script: { bottom: 1300, left: 2096, right: 3328, top: 1085 },
    width: 3440,
});

const HALF_A_SCREEN: PageBoxes = Object.freeze({
    bar: { bottom: 73, left: 806, right: 939, top: 28 },
    controls: { bottom: 935, left: 38, right: 922, top: 847 },
    header: { bottom: 233, left: 36, right: 542, top: 71 },
    height: 963,
    script: { bottom: 834, left: 38, right: 922, top: 758 },
    width: 960,
});

const TABLET: PageBoxes = Object.freeze({
    bar: { bottom: 75, left: 621, right: 754, top: 30 },
    controls: { bottom: 996, left: 30, right: 738, top: 908 },
    header: { bottom: 223, left: 29, right: 534, top: 74 },
    height: 1024,
    script: { bottom: 894, left: 30, right: 738, top: 833 },
    width: 768,
});

export const PHONE: PageBoxes = Object.freeze({
    bar: { bottom: 70, left: 250, right: 383, top: 25 },
    controls: { bottom: 819, left: 24, right: 366, top: 730 },
    header: { bottom: 215, left: 22, right: 360, top: 69 },
    height: 844,
    script: { bottom: 719, left: 24, right: 366, top: 630 },
    width: 390,
});

const PHONE_ON_ITS_SIDE: PageBoxes = Object.freeze({
    bar: { bottom: 56, left: 694, right: 827, top: 11 },
    controls: { bottom: 378, left: 33, right: 411, top: 334 },
    header: { bottom: 103, left: 32, right: 546, top: 20 },
    height: 390,
    script: { bottom: 326, left: 438, right: 811, top: 245 },
    width: 844,
});

const TINY_PHONE: PageBoxes = Object.freeze({
    bar: { bottom: 62, left: 180, right: 313, top: 17 },
    controls: { bottom: 551, left: 24, right: 296, top: 462 },
    header: { bottom: 187, left: 23, right: 296, top: 61 },
    height: 568,
    script: { bottom: 455, left: 24, right: 296, top: 352 },
    width: 320,
});

export const PAGE_SIZES = Object.freeze([
    ['a large screen', LARGE_SCREEN],
    ['a maximized window', MAXIMIZED_WINDOW],
    ['a laptop', LAPTOP],
    ['a small laptop', SMALL_LAPTOP],
    ['an old monitor', MONITOR_OLD],
    ['a very wide screen', VERY_WIDE_SCREEN],
    ['half a screen', HALF_A_SCREEN],
    ['a tablet', TABLET],
    ['a phone', PHONE],
    ['a phone on its side', PHONE_ON_ITS_SIDE],
    ['a tiny phone', TINY_PHONE],
] as const);

export function layout_of({ bar, controls, header, height, script, width }: PageBoxes): Layout {
    assert(bar.bottom < header.bottom, 'the bar does not end above the bottom of the header');
    assert(header.bottom < script.top, 'the header does not end above the script');
    assert(script.top < controls.top, 'the script does not start above the controls');
    assert(Math.min(height, width) > 0, 'the page size is not positive');

    return {
        bar_bottom: bar.bottom,
        controls_top: controls.top,
        header,
        height,
        script,
        width,
    };
}
