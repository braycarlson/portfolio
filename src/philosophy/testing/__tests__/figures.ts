import { assert } from '@/assert';
import type { Sprite } from '../engine/moment';
import { SHEETS, type SheetName } from '../engine/sheets';

const FACES: ReadonlySet<number> = new Set(Object.values(SHEETS.angela.faces).flat());

export function find_figures(sprites: readonly Sprite[], name: SheetName): Sprite[] {
    assert(name in SHEETS, 'the sprite sheet does not exist');
    assert(FACES.size > 0, 'the set of face frames is empty');
    assert(sprites.length > 0, 'the list of sprites is empty');

    return sprites.filter((sprite) => sprite.sheet === name && !is_face(sprite));
}

export function is_face({ frame, sheet }: Sprite): boolean {
    assert(frame >= 0, 'the frame index is negative');
    assert(sheet in SHEETS, 'the sprite sheet does not exist');

    return sheet === 'angela' && FACES.has(frame);
}
