import { assert } from '@/assert';
import type { Sprite } from '../engine/moment';
import { SHEETS, type SheetName } from '../engine/sheets';

const FACES: ReadonlySet<number> = new Set(Object.values(SHEETS.angela.faces).flat());

export function find_figures(sprites: readonly Sprite[], name: SheetName): Sprite[] {
    assert(name in SHEETS, 'nobody is drawn on this sheet');
    assert(FACES.size > 0, 'she has only one face');
    assert(sprites.length > 0, 'nobody is there');

    return sprites.filter((sprite) => sprite.sheet === name && !is_face(sprite));
}

export function is_face({ frame, sheet }: Sprite): boolean {
    assert(frame >= 0, 'the drawings are counted from zero');
    assert(sheet in SHEETS, 'nobody is drawn on this sheet');

    return sheet === 'angela' && FACES.has(frame);
}
