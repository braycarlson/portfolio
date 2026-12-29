import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { ASSERTIONS } from './assertions/scene';
import { CONTROL_FLOW } from './control-flow/scene';
import { DYNAMIC_MEMORY } from './dynamic-memory/scene';
import { FUNCTION_LENGTH } from './function-length/scene';
import { LOOP_BOUNDS } from './loop-bounds/scene';
import { PATH, PATH_LIT } from './path/scene';
import { POINTERS } from './pointers/scene';
import { PREPROCESSOR } from './preprocessor/scene';
import { RETURN_VALUES } from './return-values/scene';
import { SCOPE } from './scope/scene';
import { WARNINGS } from './warnings/scene';
import { PAGES } from '../content';
import type { SceneSource } from '@/philosophy/engine/scene';

const SOURCES: Readonly<Record<string, SceneSource>> = Object.freeze({
    '': PATH,
    'all-ten': PATH_LIT,
    assertions: ASSERTIONS,
    'control-flow': CONTROL_FLOW,
    'dynamic-memory': DYNAMIC_MEMORY,
    'function-length': FUNCTION_LENGTH,
    'loop-bounds': LOOP_BOUNDS,
    pointers: POINTERS,
    preprocessor: PREPROCESSOR,
    'return-values': RETURN_VALUES,
    scope: SCOPE,
    warnings: WARNINGS,
});

export function find_source(index: number): SceneSource {
    assert(index < PAGES.length, 'the page index is out of range');

    return SOURCES[at(PAGES, index).id] ?? PATH;
}
