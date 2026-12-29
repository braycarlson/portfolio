import { assert } from '@/assert';
import { is_vector, type Vector } from './vector';

const CUES_MAX = 64;

export type CueKind =
    | 'ball'
    | 'bowl'
    | 'close'
    | 'crack'
    | 'cube'
    | 'deck'
    | 'drop'
    | 'jam'
    | 'mirror'
    | 'plunge'
    | 'rise'
    | 'shard'
    | 'shatter'
    | 'snap'
    | 'spurt'
    | 'stir'
    | 'stone';

export interface CueDetail {
    readonly late?: number;
    readonly stone?: number | null;
    readonly worn?: number;
}

export interface Cue extends Required<CueDetail> {
    readonly force: number;
    readonly kind: CueKind;
    readonly spot: Vector;
}

export interface Flows {
    readonly air: number;
    readonly grind: number;
    readonly stream: number;
}

export interface Take {
    readonly cues: readonly Cue[];
    readonly cuts: boolean;
    readonly flows: Flows;
}

const FLOWS_NONE: Flows = Object.freeze({ air: 0, grind: 0, stream: 0 });

export class Cues {
    private cues: readonly Cue[] = [];
    private cuts = true;
    private flows = FLOWS_NONE;

    public add(kind: CueKind, spot: Vector, force: number, detail: CueDetail = {}): void {
        assert(kind.length > 0, 'the sound kind is empty');
        assert(is_vector(spot), 'the position of the sound is not a valid vector');
        assert(force >= 0, 'the force is negative');
        assert((detail.late ?? 0) >= 0, 'the delay is negative');

        const { late = 0, stone = null, worn = 0 } = detail;

        if (this.cues.length < CUES_MAX) {
            this.cues = [...this.cues, { force, kind, late, spot, stone, worn }];
        }
    }

    public clear(): void {
        this.cues = [];
        this.cuts = true;
        this.flows = FLOWS_NONE;
    }

    public flow(kind: keyof Flows, force: number): void {
        assert(kind in FLOWS_NONE, 'the flow kind is unknown');
        assert(force >= 0, 'the force is negative');

        this.flows = { ...this.flows, [kind]: this.flows[kind] + force };
    }

    public take(): Take {
        const { cues, cuts, flows } = this;
        assert(cues.length <= CUES_MAX, 'the number of cues exceeds the capacity');

        this.clear();
        this.cuts = false;

        return { cues, cuts, flows };
    }
}
