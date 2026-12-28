import { assert } from '@/assert';
import type { FlowName, StrikeName } from './strikes';

const FLOW_ROOM = 0.55;
const STRIKE_ROOM = 0.8;

export type PlaceName = 'camp' | 'caves' | 'forest' | 'mountains' | 'town';
export type TouchName = 'blow' | 'part' | 'shut' | 'strike' | 'tap';

export const HALLS: Readonly<Record<PlaceName, number>> = Object.freeze({
    camp: 0.12,
    caves: 0.3,
    forest: 0.16,
    mountains: 0.12,
    town: 0.16,
});

export const PLACES: Readonly<Record<string, PlaceName>> = Object.freeze({
    'assertions': 'forest',
    'boundaries': 'forest',
    'concurrency': 'town',
    'coverage': 'mountains',
    'doubles': 'forest',
    'end-to-end': 'town',
    'evening': 'camp',
    'exploratory': 'town',
    'faults': 'town',
    'flaky': 'mountains',
    'fuzzing': 'caves',
    'integration': 'town',
    'load': 'town',
    'models': 'caves',
    'mutation': 'mountains',
    'performance': 'town',
    'pipeline': 'mountains',
    'properties': 'caves',
    'regression': 'mountains',
    'simulation': 'caves',
    'smoke': 'town',
    'snapshots': 'forest',
    'start': 'forest',
    'swarm': 'caves',
    'types': 'mountains',
    'unit': 'forest',
    'why': 'forest',
});

const ROOMS: Readonly<Partial<Record<FlowName | StrikeName, number>>> = Object.freeze({
    call: 1,
    fire: 0.3,
    purr: 0.2,
    rain: 0,
    thunder: 0.3,
    wind: 0,
});

const TUNED: ReadonlySet<StrikeName> = new Set<StrikeName>([
    'bells',
    'call',
    'catch',
    'light',
    'opening',
    'red',
    'thunder',
    'trail',
    'window',
]);

export function find_place(id: string): PlaceName {
    assert(id.length > 0, 'a page has a name');

    const place = PLACES[id];
    assert(place !== undefined, `there is no page called ${id}`);

    return place;
}

export function find_room(name: FlowName | StrikeName, loops: boolean): number {
    assert(name.length > 0, 'a sound has a name');
    assert(FLOW_ROOM < STRIKE_ROOM, 'a loop fills the room');

    return ROOMS[name] ?? (loops ? FLOW_ROOM : STRIKE_ROOM);
}

export function is_tuned(name: StrikeName): boolean {
    assert(name.length > 0, 'a sound has a name');
    assert(TUNED.size > 0, 'nothing has a pitch');

    return TUNED.has(name);
}
