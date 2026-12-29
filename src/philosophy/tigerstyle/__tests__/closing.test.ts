import { afterAll, describe, expect, mock, spyOn, test } from 'bun:test';
import { assert } from '@/assert';
import { at, type Pair } from '@/philosophy/engine/vector';
import { create_view } from '../engine/view';
import { load_scene } from '../scenes';
import { read_entry } from '../scenes/biodigital-jazz/stage';
import { FRAME } from './chance';
import { create_library } from './fakes';
import { load_skin } from './skin';
import { find_box, find_room, pick_solid, read_places, type Solid } from './solid';
import { play_run, read_cast } from './stage';
import type { Cast, CastLayout } from '../engine/cast';
import type { Picture } from '../engine/scene';
import bassist_address from '../band/bassist.bin?url';
import bassist_layout from '../band/bassist.json';
import drummer_address from '../band/drummer.bin?url';
import drummer_layout from '../band/drummer.json';
import pianist_address from '../band/pianist.bin?url';
import pianist_layout from '../band/pianist.json';
import saxophonist_address from '../band/saxophonist.bin?url';
import saxophonist_layout from '../band/saxophonist.json';
import trumpeter_address from '../band/trumpeter.bin?url';
import trumpeter_layout from '../band/trumpeter.json';
import stage_address from '../scenes/biodigital-jazz/cast.bin?url';
import stage_layout from '../scenes/biodigital-jazz/cast.json';

const APART = 0.3;
const FEET = 0.12;
const FIELDS = 16;
const LONG = 60_000;
const MENU = Object.freeze([255, 61] as const);
const TALL = 720;
const WIDE = 1280;

type Loaded = readonly [layout: CastLayout, address: string];

const PLAYERS: readonly Loaded[] = Object.freeze([
    [drummer_layout, drummer_address],
    [bassist_layout, bassist_address],
    [pianist_layout, pianist_address],
    [saxophonist_layout, saxophonist_address],
    [trumpeter_layout, trumpeter_address],
]);

const library = create_library();
const skins = await Promise.all(PLAYERS.map(([layout, address]) => load_skin(layout, address)));
const stage_skin = await load_skin(stage_layout, stage_address);

afterAll(() => { mock.restore(); });

interface Moment {
    readonly platform: Solid;
    readonly players: readonly Solid[];
    readonly sign: readonly Pair[];
    readonly time: number;
}

const MOMENTS = Object.freeze(await list_moments());

async function list_moments(): Promise<readonly Moment[]> {
    assert(skins.length === PLAYERS.length, 'the numbers of skins and players differ');

    const moments: Moment[] = [];
    const scene = await load_scene('biodigital-jazz', library);
    let started = 0;

    for (const { seconds, step } of [{ seconds: 9, step: 0 }, { seconds: 13, step: 1 }]) {
        const before = started;
        started = play_run(scene, { frame: 0.1, seconds, started, step }, (picture, since) => {
            if (Math.round(since * 10) % 21 !== 0) return;

            const places = read_places(read_cast(picture, 0), stage_skin);

            moments.push({
                platform: pick_solid(stage_skin, places, (lead) => lead === 'riser'),
                players: list_players(picture),
                sign: list_seen('neon', picture),
                time: before + since,
            });
        });
    }

    assert(moments.length > 8, 'fewer than 9 moments were recorded');

    return moments;
}

function list_players({ casts }: Picture): readonly Solid[] {
    assert(casts.length > PLAYERS.length, 'the picture has too few casts');

    return PLAYERS.map(([layout], index) => {
        const cast = casts.find(({ layout: { bones } }) => bones === layout.bones);
        assert(cast !== undefined, 'the cast of the player is missing');
        const skin = at(skins, index);

        return pick_solid(skin, read_places(cast, skin), (lead) => lead.length > 0);
    });
}

function list_seen(group: string, { casts, shot }: Picture): readonly Pair[] {
    assert(group.length > 0, 'the group name is empty');
    assert(casts.length > 0, 'the list of casts is empty');
    assert(shot.angle > 0, 'the angle of the shot is not positive');

    const { matrix } = create_view(shot, WIDE / TALL);
    const rows = [0, 1, 3].map((row) => [0, 4, 8, 12].map((column) => at(matrix, row + column)));

    return at(casts, 0).read_strokes(group).flatMap(({ lines }) => (
        Array.from({ length: lines.length / FIELDS }, (_, index): Pair => {
            const place = [0, 1, 2].map((axis) => lines[index * FIELDS + axis] ?? 0);
            const seen = rows.map((row) => at(row, 3) + place.reduce((sum, value, axis) => (
                sum + value * at(row, axis)
            ), 0));

            return [
                (1 + at(seen, 0) / at(seen, 2)) * WIDE / 2,
                (1 - at(seen, 1) / at(seen, 2)) * TALL / 2,
            ];
        })
    ));
}

describe('the band on the closing page', () => {
    test('the players reappear one by one after the bow', async () => {
        const scene = await load_scene('biodigital-jazz', library);
        const shown = new Map<Cast, number>();
        let played = 0;
        let started = 0;

        started = play_run(scene, { frame: FRAME, seconds: 8, started, step: 1 }, ({ casts }) => {
            if (played === 0) {
                for (const cast of casts.slice(1)) {
                    spyOn(cast, 'level').mockImplementation((_, { grown = 1, light = 1 }) => {
                        shown.set(cast, Math.max(shown.get(cast) ?? 0, grown * light));
                    });
                }
            }

            played += 1;
        });

        started = play_run(scene, { frame: FRAME, seconds: 5, started, step: 2 }, () => {
            shown.clear();
        });

        play_run(scene, { frame: FRAME, seconds: 5, started, step: 1 }, ({ casts }, since) => {
            const [, ...players] = casts;
            const lights = players.map((cast) => shown.get(cast) ?? 0);
            shown.clear();

            if (players.length > PLAYERS.length) return;

            for (const [index, light] of lights.entries()) {
                const late = since - read_entry(index);

                if (late < 0) expect([index, since, light]).toEqual([index, since, 0]);
                if (late > 1) expect(light).toBeGreaterThan(0.5);
            }

            if (since > 0.45) expect(at(lights, 0)).toBeGreaterThan(0.9);
        });
    }, LONG);

    test('the players are at least 0.3 apart', () => {
        for (const { players, time } of MOMENTS) {
            for (const [index, one] of players.entries()) {
                for (const [other, two] of players.entries()) {
                    if (other <= index) continue;

                    const room = find_room(one, two, APART);
                    expect([time, index, other, room]).toEqual([time, index, other, APART]);
                }
            }
        }
    }, LONG);

    test('only the drum kit stands on the platform', () => {
        for (const { platform, players: [kit, ...others], time } of MOMENTS) {
            assert(kit !== undefined, 'the solid of the drummer is missing');
            const top = platform.corners.map((corner) => at(platform.places, corner));
            const { high, low } = find_box(top);
            const feet = kit.places.filter((place) => place[1] < high[1] + FEET);

            expect(feet.length).toBeGreaterThan(20);

            for (const [x, y, z] of feet) {
                expect(y).toBeGreaterThan(high[1] - FEET);
                expect([time, x > low[0], x < high[0]]).toEqual([time, true, true]);
                expect([time, z > low[2], z < high[2]]).toEqual([time, true, true]);
            }

            for (const [index, other] of others.entries()) {
                const room = find_room(other, platform, APART);
                expect([time, index, room]).toEqual([time, index, APART]);
            }
        }
    }, LONG);

    test('the neon sign does not cover the menu', () => {
        for (const { sign, time } of MOMENTS.filter(({ time }) => time > 5)) {
            const covered = sign.filter(([x, y]) => x < MENU[0] && y < MENU[1]);

            expect([time, covered]).toEqual([time, []]);
        }
    });
});
