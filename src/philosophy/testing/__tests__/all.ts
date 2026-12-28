import type { Scene } from '../engine/watch';
import { SCENE as assertions } from '../scenes/assertions';
import { SCENE as boundaries } from '../scenes/boundaries';
import { SCENE as concurrency } from '../scenes/concurrency';
import { SCENE as coverage } from '../scenes/coverage';
import { SCENE as doubles } from '../scenes/doubles';
import { SCENE as end_to_end } from '../scenes/end_to_end';
import { SCENE as evening } from '../scenes/evening';
import { SCENE as exploratory } from '../scenes/exploratory';
import { SCENE as faults } from '../scenes/faults';
import { SCENE as flaky } from '../scenes/flaky';
import { SCENE as fuzzing } from '../scenes/fuzzing';
import { SCENE as integration } from '../scenes/integration';
import { SCENE as load } from '../scenes/load';
import { SCENE as models } from '../scenes/models';
import { SCENE as mutation } from '../scenes/mutation';
import { SCENE as performance } from '../scenes/performance';
import { SCENE as pipeline } from '../scenes/pipeline';
import { SCENE as properties } from '../scenes/properties';
import { SCENE as regression } from '../scenes/regression';
import { SCENE as simulation } from '../scenes/simulation';
import { SCENE as smoke } from '../scenes/smoke';
import { SCENE as snapshots } from '../scenes/snapshots';
import { SCENE as start } from '../scenes/start';
import { SCENE as swarm } from '../scenes/swarm';
import { SCENE as types } from '../scenes/types';
import { SCENE as unit } from '../scenes/unit';
import { SCENE as why } from '../scenes/why';

export const SCENES: Readonly<Record<string, Scene>> = Object.freeze({
    assertions,
    boundaries,
    concurrency,
    coverage,
    doubles,
    'end-to-end': end_to_end,
    evening,
    exploratory,
    faults,
    flaky,
    fuzzing,
    integration,
    load,
    models,
    mutation,
    performance,
    pipeline,
    properties,
    regression,
    simulation,
    smoke,
    snapshots,
    start,
    swarm,
    types,
    unit,
    why,
});
