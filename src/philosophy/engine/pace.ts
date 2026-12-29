import { assert } from '@/assert';
import { ComputerPace } from './computer_pace';
import { HandheldPace } from './handheld_pace';
import type { Price } from './gauge';

const STRONG_MILLISECONDS = 7.5;

export class Pace {
    private pixels = 0;
    private rules: ComputerPace | HandheldPace;
    private readonly time: () => number;
    private readonly top: number;

    constructor(top: number, handheld: boolean, time: () => number) {
        assert(top > 0, 'the picture has no detail');
        assert(typeof handheld === 'boolean', 'the device is held in a hand or it is not');
        assert(typeof time === 'function', 'nobody knows how long a picture takes');

        this.rules = handheld ? new HandheldPace(top) : new ComputerPace(top, time);
        this.time = time;
        this.top = top;
    }

    public get detail(): number {
        const { detail } = this.rules;
        assert(detail <= this.top, 'the picture has more detail than it may have');

        return detail;
    }

    public change(): void {
        this.rules.change();
    }

    public expect(price: Price): void {
        assert(price.fixed >= 0, 'a picture is never made before it is begun');
        assert(price.whole >= 0, 'a sharper picture is never made sooner');

        const { rules, time, top } = this;

        if (rules instanceof ComputerPace) return;

        if (price.fixed + price.whole <= STRONG_MILLISECONDS) {
            this.rules = new ComputerPace(top, time);
        } else {
            rules.expect(price);
        }
    }

    public forget(): void {
        if (this.rules instanceof ComputerPace) this.rules.change();
        else this.rules.forget();
    }

    public note(stall: number): void {
        assert(stall >= 0, 'a frame takes time');

        this.rules.note(stall);
    }

    public resize(pixels: number): void {
        assert(pixels > 0, 'the picture has no size');

        if (pixels === this.pixels) return;

        this.pixels = pixels;

        if (this.rules instanceof ComputerPace) this.rules.change();
    }

    public rest(): void {
        this.rules.rest();
    }

    public skip(): void {
        this.rules.skip();
    }
}
