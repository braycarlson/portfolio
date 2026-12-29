import { assert } from '@/assert';
import { create_random, type Random } from '@/philosophy/engine/random';
import { describe_sound, SOUND_NAMES, type SoundId, type SoundName } from './catalog';
import { render_bowl, render_chime, render_knock, render_shard, render_shatter } from './glass';
import { render_air, render_grind, render_still, render_stream, render_tone } from './layers';
import { level_to } from './loudness';
import { render_room } from './room';
import {
    render_crack,
    render_jam,
    render_lap,
    render_note,
    render_snap,
    render_tap,
    render_thud,
    render_tock,
    render_touch,
} from './stone';
import { render_close, render_drop, render_plunge, render_rise } from './water';
import { render_deck } from './wood';

const SEEDS = 1000;

const RENDERS: Readonly<Record<SoundName, (random: Random, index: number) => Float32Array>> =
    Object.freeze({
        air: render_air,
        bowl: render_bowl,
        chime: render_chime,
        close: render_close,
        crack: render_crack,
        deck: render_deck,
        drop: render_drop,
        grind: render_grind,
        jam: render_jam,
        knock: render_knock,
        lap: render_lap,
        note: render_note,
        plunge: render_plunge,
        rise: render_rise,
        room: render_room,
        shard: render_shard,
        shatter: render_shatter,
        snap: render_snap,
        still: render_still,
        stream: render_stream,
        tap: render_tap,
        thud: render_thud,
        tock: render_tock,
        tone: render_tone,
        touch: render_touch,
    });

export function render_sound({ index, name }: SoundId): Float32Array {
    assert(name in RENDERS, 'the sound has no render function');
    assert(index >= 0, 'the sound index is negative');

    const { loudness, total } = describe_sound(name);
    assert(index < total, 'the sound index is out of range');

    const random = create_random(SEEDS * SOUND_NAMES.indexOf(name) + index);
    const samples = RENDERS[name](random, index);
    assert(samples.length > 0, 'the list of samples is empty');

    return loudness === null ? samples : level_to(samples, loudness);
}
