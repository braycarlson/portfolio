import { assert } from '@/utils/assert';
import type { Box, Layout } from '@/explainers/engine/framing';

export interface PageBoxes {
    readonly controls: Box;
    readonly header: Box;
    readonly height: number;
    readonly name: Box;
    readonly script: Box;
    readonly sound: Box;
    readonly width: number;
}

const LARGE_SCREEN: PageBoxes = Object.freeze({
    controls: { bottom: 1397, left: 101, right: 870, top: 1326 },
    header: { bottom: 339, left: 99, right: 926, top: 72 },
    height: 1440,
    name: { bottom: 127, left: 2192, right: 2389, top: 56 },
    script: { bottom: 1307, left: 1434, right: 2459, top: 1112 },
    sound: { bottom: 104, left: 2426, right: 2459, top: 71 },
    width: 2560,
});

const MAXIMIZED_WINDOW: PageBoxes = Object.freeze({
    controls: { bottom: 935, left: 73, right: 650, top: 883 },
    header: { bottom: 238, left: 71, right: 650, top: 48 },
    height: 963,
    name: { bottom: 87, left: 1658, right: 1797, top: 36 },
    script: { bottom: 871, left: 1078, right: 1847, top: 730 },
    sound: { bottom: 71, left: 1824, right: 1847, top: 48 },
    width: 1920,
});

export const LAPTOP: PageBoxes = Object.freeze({
    controls: { bottom: 873, left: 57, right: 490, top: 829 },
    header: { bottom: 210, left: 55, right: 561, top: 45 },
    height: 900,
    name: { bottom: 79, left: 1214, right: 1339, top: 35 },
    script: { bottom: 817, left: 806, right: 1383, top: 704 },
    sound: { bottom: 65, left: 1362, right: 1383, top: 45 },
    width: 1440,
});

const SMALL_LAPTOP: PageBoxes = Object.freeze({
    controls: { bottom: 745, left: 54, right: 465, top: 700 },
    header: { bottom: 195, left: 53, right: 558, top: 38 },
    height: 768,
    name: { bottom: 73, left: 1143, right: 1268, top: 28 },
    script: { bottom: 691, left: 764, right: 1312, top: 583 },
    sound: { bottom: 59, left: 1291, right: 1312, top: 38 },
    width: 1366,
});

const MONITOR_OLD: PageBoxes = Object.freeze({
    controls: { bottom: 745, left: 40, right: 361, top: 700 },
    header: { bottom: 190, left: 39, right: 544, top: 38 },
    height: 768,
    name: { bottom: 73, left: 815, right: 940, top: 28 },
    script: { bottom: 691, left: 573, right: 984, top: 601 },
    sound: { bottom: 59, left: 963, right: 984, top: 38 },
    width: 1024,
});

const VERY_WIDE_SCREEN: PageBoxes = Object.freeze({
    controls: { bottom: 1397, left: 112, right: 1064, top: 1319 },
    header: { bottom: 367, left: 108, right: 1033, top: 71 },
    height: 1440,
    name: { bottom: 132, left: 3034, right: 3251, top: 54 },
    script: { bottom: 1300, left: 2096, right: 3328, top: 1085 },
    sound: { bottom: 107, left: 3293, right: 3328, top: 72 },
    width: 3440,
});

const HALF_A_SCREEN: PageBoxes = Object.freeze({
    controls: { bottom: 935, left: 38, right: 922, top: 847 },
    header: { bottom: 237, left: 36, right: 542, top: 75 },
    height: 963,
    name: { bottom: 79, left: 38, right: 158, top: 34 },
    script: { bottom: 834, left: 38, right: 922, top: 758 },
    sound: { bottom: 65, left: 901, right: 922, top: 44 },
    width: 960,
});

const TABLET: PageBoxes = Object.freeze({
    controls: { bottom: 996, left: 30, right: 738, top: 908 },
    header: { bottom: 227, left: 29, right: 534, top: 79 },
    height: 1024,
    name: { bottom: 82, left: 30, right: 150, top: 37 },
    script: { bottom: 894, left: 30, right: 738, top: 833 },
    sound: { bottom: 68, left: 717, right: 738, top: 47 },
    width: 768,
});

export const PHONE: PageBoxes = Object.freeze({
    controls: { bottom: 819, left: 24, right: 366, top: 730 },
    header: { bottom: 216, left: 22, right: 360, top: 70 },
    height: 844,
    name: { bottom: 73, left: 24, right: 143, top: 28 },
    script: { bottom: 719, left: 24, right: 366, top: 630 },
    sound: { bottom: 59, left: 346, right: 366, top: 38 },
    width: 390,
});

const PHONE_ON_ITS_SIDE: PageBoxes = Object.freeze({
    controls: { bottom: 378, left: 33, right: 354, top: 334 },
    header: { bottom: 103, left: 32, right: 546, top: 20 },
    height: 390,
    name: { bottom: 54, left: 652, right: 767, top: 10 },
    script: { bottom: 326, left: 438, right: 811, top: 245 },
    sound: { bottom: 40, left: 790, right: 811, top: 20 },
    width: 844,
});

const TINY_PHONE: PageBoxes = Object.freeze({
    controls: { bottom: 551, left: 24, right: 296, top: 462 },
    header: { bottom: 182, left: 23, right: 296, top: 56 },
    height: 568,
    name: { bottom: 59, left: 24, right: 143, top: 14 },
    script: { bottom: 455, left: 24, right: 296, top: 352 },
    sound: { bottom: 45, left: 276, right: 296, top: 24 },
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

export function layout_of({ controls, header, height, name, script, width }: PageBoxes): Layout {
    assert(name.bottom < header.bottom, 'the name ends below the title');
    assert(header.bottom < script.top, 'the title and the sentence overlap');
    assert(script.top < controls.top, 'the sentence starts below the player');
    assert(Math.min(height, width) > 0, 'the page has no size');

    return {
        controls_top: controls.top,
        header,
        height,
        name_bottom: name.bottom,
        script,
        width,
    };
}
