import { smooth } from '@/explainers/engine/easing';
import { assert } from '@/utils/assert';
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
    assert(title.gone >= 0, 'a title is erased from its first letter');
    assert(title.grown >= 0, 'a title is written from its first letter');
    assert(pace.erase > 0, 'a title takes time to erase');
    assert(pace.write > 0, 'a title takes time to write');
    assert(typeof wanted === 'boolean', 'a title is wanted or not');
    assert(spent >= 0, 'time ran backwards');

    const { gone, grown } = title;

    if (gone >= 1) return TITLE_BLANK;
    if (gone > 0) return { gone: Math.min(1, gone + spent / pace.erase), grown };
    if (wanted) return { gone, grown: Math.min(1, grown + spent / pace.write) };

    return grown > 0 ? { gone: Math.min(1, spent / pace.erase), grown } : TITLE_BLANK;
}

export function read_title({ gone, grown }: Title): Pick<Level, 'cover' | 'gone' | 'grown'> {
    assert(gone <= 1, 'a title is erased once');
    assert(grown <= 1, 'a title is written once');

    return {
        cover: grown > 0 && gone < 1 ? 1 : 0,
        gone: smooth(0, 1, gone) * GONE,
        grown: smooth(0, 1, grown),
    };
}
