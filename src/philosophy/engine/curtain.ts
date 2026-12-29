import { assert } from '@/assert';

const DAWN_EASING = 'cubic-bezier(0.33, 1, 0.68, 1)';
const DAWN_OPACITY = 0.65;
const DAWN_SECONDS = 12;
const DOWN_SECONDS = 0.4;
const SUDDEN_SECONDS = 1e-6;
const UP_SECONDS = 1.1;

export interface Curtain {
    readonly light: number;
    readonly settled: boolean;

    advance: (seconds: number) => boolean;
    close: (sudden: boolean) => void;
    dawn: () => void;
    open: (sudden: boolean) => void;
    prepare: (sudden: boolean) => void;
}

interface Fade {
    readonly easing: string;
    readonly goal: number;
    readonly seconds: number;
}

function fade_element(canvas: HTMLCanvasElement, { easing, goal, seconds }: Fade): Animation {
    assert(canvas !== null, 'the canvas is null');
    assert(easing.length > 0, 'the easing of the fade is empty');
    assert(goal >= 0, 'the target opacity is negative');
    assert(goal <= 1, 'the target opacity is greater than 1');
    assert(seconds >= 0, 'the fade time is negative');

    const opacity = Number(getComputedStyle(canvas).opacity);
    const duration = 1000 * seconds * Math.abs(goal - opacity);
    const fill = goal < 1 ? 'forwards' : 'none';

    return canvas.animate({ opacity: [opacity, goal] }, { duration, easing, fill });
}

export class ElementCurtain implements Curtain {
    private readonly canvas: HTMLCanvasElement;
    private fade: Animation;

    public readonly light = 1;

    constructor(canvas: HTMLCanvasElement) {
        assert(canvas.isConnected, 'the canvas is not in the document');

        this.canvas = canvas;
        this.fade = fade_element(canvas, { easing: 'linear', goal: 0, seconds: 0 });
    }

    private move(fade: Fade): void {
        assert(fade.easing.length > 0, 'the easing of the fade is empty');

        const { canvas, fade: before } = this;
        this.fade = fade_element(canvas, fade);
        before.cancel();
    }

    public get settled(): boolean {
        return this.fade.playState === 'finished';
    }

    public advance(): boolean {
        return false;
    }

    public close(sudden: boolean): void {
        this.move({ easing: 'linear', goal: 0, seconds: sudden ? 0 : DOWN_SECONDS });
    }

    public dawn(): void {
        this.move({ easing: DAWN_EASING, goal: DAWN_OPACITY, seconds: DAWN_SECONDS });
    }

    public open(sudden: boolean): void {
        this.move({ easing: 'linear', goal: 1, seconds: sudden ? 0 : UP_SECONDS });
    }

    public prepare(): void {
        assert(this.settled, 'the previous fade has not ended');
    }
}

export class PictureCurtain implements Curtain {
    private readonly canvas: HTMLCanvasElement;
    private cover: Animation;
    private goal = 0;
    private hidden = true;
    private seconds = DOWN_SECONDS;
    private shown = 0;

    constructor(canvas: HTMLCanvasElement) {
        assert(canvas.isConnected, 'the canvas is not in the document');

        this.canvas = canvas;
        this.cover = fade_element(canvas, { easing: 'linear', goal: 0, seconds: 0 });
    }

    private hide(hidden: boolean): void {
        assert(typeof hidden === 'boolean', 'the hidden flag is not a boolean');

        if (this.hidden === hidden) return;

        const { canvas, cover } = this;
        this.hidden = hidden;
        this.cover = fade_element(canvas, { easing: 'linear', goal: hidden ? 0 : 1, seconds: 0 });
        cover.cancel();
    }

    public get light(): number {
        return this.shown;
    }

    public get settled(): boolean {
        return this.hidden || this.shown === this.goal;
    }

    public advance(seconds: number): boolean {
        assert(seconds >= 0, 'the number of seconds is negative');
        assert(this.seconds > 0, 'the fade time is not positive');

        if (this.settled) return false;

        const { goal, shown } = this;
        const step = seconds / this.seconds;
        this.shown = goal > shown ? Math.min(goal, shown + step) : Math.max(goal, shown - step);

        return this.shown !== shown;
    }

    public close(sudden: boolean): void {
        assert(typeof sudden === 'boolean', 'the sudden flag is not a boolean');

        this.goal = 0;
        this.seconds = DOWN_SECONDS;

        if (sudden) this.hide(true);
    }

    public dawn(): void {
        assert(this.shown === 0, 'the picture is already visible');
    }

    public open(sudden: boolean): void {
        assert(typeof sudden === 'boolean', 'the sudden flag is not a boolean');

        this.goal = 1;
        this.seconds = sudden ? SUDDEN_SECONDS : UP_SECONDS;
        this.hide(false);
    }

    public prepare(sudden: boolean): void {
        assert(this.settled, 'the previous fade has not ended');

        if (sudden) this.hide(true);

        this.goal = sudden ? 1 : 0;
        this.shown = this.goal;
    }
}
