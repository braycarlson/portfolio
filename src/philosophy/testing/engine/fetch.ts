import { assert } from '@/assert';
import { find_file } from './files';

const ANSWER_BROKEN = 500;
const TRIES = 3;
const WAIT_MS = 600;

export type Ask = (address: string) => Promise<Response>;

export async function fetch_answer(
    address: string,
    ask: Ask = fetch,
    wait: (milliseconds: number) => Promise<void> = pause,
): Promise<Response> {
    assert(address.length > 0, 'the URL of the picture is empty');
    assert(TRIES > 1, 'the number of attempts is not greater than 1');

    let failure = '';

    for (let attempt = 1; attempt <= TRIES; attempt += 1) {
        const [asked] = await Promise.allSettled([ask(address)]);

        if (asked.status === 'fulfilled') {
            const { value } = asked;

            if (value.ok) return value;

            failure = `the server said ${value.status}`;

            if (value.status < ANSWER_BROKEN) break;
        } else {
            failure = String(asked.reason);
        }

        if (attempt < TRIES) await wait(WAIT_MS * attempt);
    }

    throw new Error(`The picture at ${address} did not load: ${failure}.`);
}

export async function fetch_image(name: string): Promise<ImageBitmap> {
    assert(name.length > 0, 'the picture name is empty');

    const answer = await fetch_answer(find_file(name));
    const image = await answer.blob();
    assert(image.size > 0, 'the picture file is empty');

    return createImageBitmap(image, {
        'colorSpaceConversion': 'none',
        'premultiplyAlpha': is_mixed(name) ? 'premultiply' : 'none',
    });
}

function is_mixed(name: string): boolean {
    assert(name.length > 0, 'the picture name is empty');

    return name.startsWith('strip-') && !name.endsWith('-relief');
}

function pause(milliseconds: number): Promise<void> {
    assert(milliseconds > 0, 'the wait time is not positive');

    return new Promise((done) => { setTimeout(done, milliseconds); });
}
