import { assert } from '@/assert';
import { clamp, smooth } from './easing';

const EASE_SECONDS = 0.8;

export class Rest {
    private speed = 1;

    public get deep(): boolean {
        return this.speed === 0;
    }

    public advance(seconds: number, wanted: boolean): number {
        assert(seconds >= 0, 'time ran backwards');
        assert(typeof wanted === 'boolean', 'the picture comes to rest or it goes on');

        const change = seconds / EASE_SECONDS;
        this.speed = clamp(this.speed + (wanted ? -change : change), 0, 1);
        const paced = seconds * smooth(0, 1, this.speed);
        assert(paced <= seconds, 'a picture that comes to rest does not hurry');

        return paced;
    }
}
