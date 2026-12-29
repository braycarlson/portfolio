import { assert } from '@/assert';
import { smooth } from '@/philosophy/engine/easing';
import type { Level } from './paint';

const GONE = 1.05;

export interface Title {
    readonly gone: number;
    readonly grown: number;
}

export interface TitlePace {
    readonly erase: number;
    readonly write: number;
}

export const TITLE_BLANK: Title = Object.freeze({ gone: 0, grown: 0 });

export function advance_title(
    title: Title,
    pace: TitlePace,
    wanted: boolean,
    spent: number,
): Title {
    assert(title.gone >= 0, 'the erased share of the title is negative');
    assert(title.grown >= 0, 'the written share of the title is negative');
    assert(pace.erase > 0, 'the erase time is not positive');
    assert(pace.write > 0, 'the write time is not positive');
    assert(typeof wanted === 'boolean', 'the wanted flag is not a boolean');
    assert(spent >= 0, 'the elapsed time is negative');

    const { gone, grown } = title;

    if (gone >= 1) return TITLE_BLANK;
    if (gone > 0) return { gone: Math.min(1, gone + spent / pace.erase), grown };
    if (wanted) return { gone, grown: Math.min(1, grown + spent / pace.write) };

    return grown > 0 ? { gone: Math.min(1, spent / pace.erase), grown } : TITLE_BLANK;
}

export function read_title({ gone, grown }: Title): Pick<Level, 'cover' | 'gone' | 'grown'> {
    assert(gone <= 1, 'the erased share of the title is greater than 1');
    assert(grown <= 1, 'the written share of the title is greater than 1');

    return {
        cover: grown > 0 && gone < 1 ? 1 : 0,
        gone: smooth(0, 1, gone) * GONE,
        grown: smooth(0, 1, grown),
    };
}
