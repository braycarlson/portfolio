import { assert } from '@/assert';
import { clamp, mix } from '@/philosophy/engine/easing';
import { at, is_vector, type Vector } from '@/philosophy/engine/vector';
import type { Part } from '../engine/parts';
import { find_thing } from '../engine/sheets';

const PAPERS: readonly string[] = Object.freeze(['cream', 'sky', 'cream', 'rose', 'cream']);
const PICTURES = 4;
const TURNS = 8;

export interface Flight {
    readonly from: Vector;
    readonly high: number;
    readonly index: number;
    readonly seconds: number;
    readonly to: Vector;
}

export function fly({ from, high, index, seconds, to }: Flight, since: number): Part {
    assert(is_vector(from, to), 'the scrap flies nowhere');
    assert(high >= 0, 'a scrap flies up first');
    assert(index >= 0, 'the scraps are counted from zero');
    assert(seconds > 0, 'a flight takes some time');
    assert(Number.isFinite(since), 'the scrap never leaves');

    if (since < 0) return {};
    if (since > seconds) return {};

    const share = clamp(since / seconds, 0, 1);
    const drift = Math.sin(index * 2.4) * 16 * share * (1 - share);
    const picture = (index + Math.floor(since * TURNS)) % PICTURES;
    const paper = at(PAPERS, index % PAPERS.length);

    return {
        sprites: [{
            cast: 0,
            frame: find_thing('common', `scrap-${paper}-${picture}`),
            lit: 1.3,
            place: [
                mix(from[0], to[0], share),
                mix(from[1], to[1], share * share) + 4 * (high + drift) * share * (1 - share),
                mix(from[2], to[2], share),
            ],
            sheet: 'common',
        }],
    };
}
