import { assert } from '@/assert';
import { at } from '@/philosophy/engine/vector';
import { load_scene } from '../scenes';
import { load_program } from '../scenes/programs';
import { read_level, type Cue, type Moment } from '../sound/cue';
import { play_run, type Run } from './stage';
import type { Library } from '../engine/library';
import type { Picture, Scene } from '../engine/scene';
import type { ClipEntry } from '../sound/clips';

const BEFORE_FRAME = 1 / 30;
const BEFORE_SECONDS = 3;
const EXACT = 1e-6;
const EXTRA_SECONDS = 1;
const FRAMES_MOST = 10_000;
const LOUD = 0.6;
const ONSET = 0.03;

export type Notes = Readonly<Record<
    string,
    Readonly<Record<string, readonly (readonly (number | string)[])[]>>
>>;

export interface Heard {
    readonly finger: number;
    readonly late: number;
    readonly long: number;
    readonly loud: number;
    readonly name: number | string;
    readonly voice: string;
}

export interface Show {
    readonly frame: number;
    readonly notes: Notes;
    readonly page: string;
    readonly step: number;
    readonly voices: readonly string[];
}

type Table = Readonly<Record<string, ClipEntry>>;

export type Listen = (picture: Picture, heard: readonly Heard[]) => void;

export async function attend(library: Library, show: Show, listen: Listen): Promise<number> {
    assert(library !== null, 'the library is null');
    assert(Object.keys(show.notes).length > 0, 'the table of notes is empty');
    assert(show.voices.length > 0, 'the list of voices is empty');
    assert(typeof listen === 'function', 'the listen callback is not a function');

    const { frame, notes, page, step, voices } = show;
    const [scene, program] = await Promise.all([load_scene(page, library), load_program(page)]);
    const cues = at(program.sheet, step).filter(({ clips }) => clips.some((clip) => notes[clip]));
    assert(cues.length > 0, 'the step has no cues with notes');

    let now = play_before(scene, page, step);
    let soon = frame;
    const ends = cues.map((cue) => now[cue.clock] + read_whole(cue, show, program.source.table));
    const written = cues.flatMap((cue) => count_takes(cue, show));

    for (let count = 0; count < FRAMES_MOST; count += 1) {
        if (cues.every(({ clock }, index) => now[clock] > at(ends, index))) {
            return written.reduce((sum, take) => sum + take, 0);
        }

        const { since: before, started } = now;
        const spent = Math.min(frame, soon);

        play_run(scene, { ...once(spent), since: before, started, step }, (picture, since) => {
            const { clock, time: world } = picture;
            now = { ...now, clock, since, started: started + spent, world };
            const heard = cues.flatMap((cue) => (
                voices.flatMap((voice) => list_heard(cue, notes, voice, now))
            ));
            soon = read_soon(heard);
            listen(picture, heard);
        });
    }

    throw new Error('The music does not end.');
}

export function list_onsets(heard: readonly Heard[]): readonly Heard[] {
    assert(heard.every(({ late }) => Number.isFinite(late)), 'the delay of a note is not finite');
    assert(LOUD > 0, 'the loudness threshold is not positive');

    return heard.filter(({ late, loud }) => loud > LOUD && Math.abs(late) < EXACT);
}

export function list_struck(heard: readonly Heard[]): readonly Heard[] {
    assert(heard.every(({ late }) => Number.isFinite(late)), 'the delay of a note is not finite');
    assert(LOUD > 0, 'the loudness threshold is not positive');

    return heard.filter(({ late, loud }) => loud > LOUD && Math.abs(late - ONSET) < EXACT);
}

function count_takes({ clips }: Cue, { notes, voices }: Show): readonly number[] {
    assert(clips.length > 0, 'the cue has no clips');
    assert(Object.keys(notes).length > 0, 'the table of notes is empty');
    assert(voices.length > 0, 'the list of voices is empty');

    const takes = new Map(clips.map((clip) => {
        const written = voices.flatMap((voice) => notes[clip]?.[voice] ?? []);

        return [JSON.stringify(written), written.length] as const;
    }));

    return [...takes.values()];
}

function list_heard(cue: Cue, notes: Notes, voice: string, moment: Moment): readonly Heard[] {
    assert(cue.clips.length > 0, 'the cue has no clips');
    assert(Object.keys(notes).length > 0, 'the table of notes is empty');
    assert(voice.length > 0, 'the voice name is empty');
    assert(moment.since >= 0, 'the elapsed time is negative');

    const { clips, clock, every, from, long } = cue;
    const time = moment[clock] - from;
    const ends = Math.min(long, every > 0 ? every : Infinity);
    const loud = read_level(cue, moment) / cue.level;
    const now = every > 0 ? Math.floor(time / every) : 0;
    const rounds = every > 0 ? [now - 1, now, now + 1] : [0];

    if (loud === 0) return [];

    return rounds.filter((round) => round >= 0).flatMap((round) => (
        (notes[at(clips, round % clips.length)]?.[voice] ?? [])
            .filter(([start = 0]) => Number(start) < ends)
            .map(([start = 0, name = 0, lasts = 0, , finger = 0]): Heard => ({
                finger: Number(finger),
                late: time - round * every - Number(start),
                long: Number(lasts),
                loud,
                name,
                voice,
            }))
    ));
}

function once(spent: number): Pick<Run, 'frame' | 'seconds'> {
    assert(spent > 0, 'the frame time is not positive');
    assert(Number.isFinite(spent), 'the frame time is not finite');

    return { frame: spent, seconds: spent * 1.5 };
}

function play_before(scene: Scene, id: string, step: number): Moment {
    assert(id.length > 0, 'the page id is empty');
    assert(step >= 0, 'the step index is negative');
    assert(step < scene.stills.length, 'the step index is out of range');

    let [started, world] = [0, 0];

    for (let before = 0; before < step; before += 1) {
        const run = { frame: BEFORE_FRAME, seconds: BEFORE_SECONDS, started, step: before };
        started = play_run(scene, run, ({ time }) => { world = time; });
    }

    return { clock: 0, id, leaving: false, since: 0, started, step, still: false, world };
}

function read_soon(heard: readonly Heard[]): number {
    assert(heard.every(({ late }) => Number.isFinite(late)), 'the delay of a note is not finite');
    assert(EXACT < ONSET, 'the tolerance is not less than the onset time');

    const marks = heard.flatMap(({ late }) => [-late, ONSET - late]);

    return Math.min(...marks.filter((soon) => soon > EXACT));
}

function read_whole(cue: Cue, show: Show, table: Table): number {
    assert(cue.every >= 0, 'the loop length is negative');
    assert(show.voices.length > 0, 'the list of voices is empty');
    assert(cue.clips.every((clip) => table[clip] !== undefined), 'a clip of the cue is missing');

    const { clips, every, from, rise } = cue;
    const takes = count_takes(cue, show).length;
    const long = every > 0 ? every * takes : table[at(clips, 0)]?.long ?? 0;
    assert(long > 0, 'the duration is not positive');

    return Math.max(0, from, rise?.to ?? 0) + long + EXTRA_SECONDS;
}
