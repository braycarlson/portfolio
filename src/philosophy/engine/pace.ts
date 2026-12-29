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
        assert(top > 0, 'the maximum detail level is not positive');
        assert(typeof handheld === 'boolean', 'the handheld flag is not a boolean');
        assert(typeof time === 'function', 'the timing callback is not a function');

        this.rules = handheld ? new HandheldPace(top) : new ComputerPace(top, time);
        this.time = time;
        this.top = top;
    }

    public get detail(): number {
        const { detail } = this.rules;
        assert(detail <= this.top, 'the detail level is greater than the maximum');

        return detail;
    }

    public change(): void {
        this.rules.change();
    }

    public expect(price: Price): void {
        assert(price.fixed >= 0, 'the fixed time is negative');
        assert(price.whole >= 0, 'the variable time is negative');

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
        assert(stall >= 0, 'the stall time is negative');

        this.rules.note(stall);
    }

    public resize(pixels: number): void {
        assert(pixels > 0, 'the number of pixels is not positive');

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
