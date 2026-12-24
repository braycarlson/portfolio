import { afterAll, expect, mock, test } from 'bun:test';
import { assert } from '@/utils/assert';
import { load_scene } from '../scenes';
import { list_strains, read_bends } from './arms';
import { create_library } from './fakes';
import { load_skin } from './skin';
import { find_room, pick_solid, read_places } from './solid';
import { play_run, read_cast } from './stage';
import address from '../scenes/power-of-ten/cast.bin?url';
import layout from '../scenes/power-of-ten/cast.json';
import type { Side } from '../engine/figure';

const APART = 0.1;
const FRAME = 1 / 30;
const LONG = 60_000;
const SECONDS = 16;
const SIDES = Object.freeze(['Left', 'Right'] as const);
const TORSO = Object.freeze(['Hips', 'LowerBack', 'Spine', 'Spine1'] as const);

const library = create_library();
const skin = await load_skin(layout, address);

afterAll(() => { mock.restore(); });

function is_lower_arm(lead: string, side: Side): boolean {
    assert(lead.length > 0, 'a bone has a name');
    assert(side.length > 0, 'an arm is left or right');

    return ['ForeArm', 'Hand', 'Twist'].some((part) => lead === side + part);
}

test('his arms bend only the way arms can, on every step of the page', async () => {
    const scene = await load_scene('power-of-ten', library);
    const strains: string[] = [];
    let started = 0;

    for (const step of scene.stills.keys()) {
        started = play_run(scene, { frame: FRAME, seconds: SECONDS, started, step }, (picture) => {
            for (const side of SIDES) {
                strains.push(...list_strains(read_bends(read_cast(picture, 0), '', side)));
            }
        });
    }

    expect(strains).toEqual([]);
}, LONG);

test('his elbows are close to his body and never in it', async () => {
    const scene = await load_scene('power-of-ten', library);
    let started = 0;

    for (const step of scene.stills.keys()) {
        started = play_run(scene, { frame: 0.4, seconds: SECONDS, started, step }, (picture) => {
            const places = read_places(read_cast(picture, 0), skin);
            const torso = pick_solid(skin, places, (lead) => TORSO.some((part) => part === lead));

            for (const side of SIDES) {
                const arm = pick_solid(skin, places, (lead) => is_lower_arm(lead, side));

                expect([step, side, find_room(torso, arm, APART)]).toEqual([step, side, APART]);
            }
        });
    }
}, LONG);
