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
    assert(address.length > 0, 'a picture has an address');
    assert(TRIES > 1, 'nothing is tried twice');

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
    assert(name.length > 0, 'a picture has a name');

    const answer = await fetch_answer(find_file(name));
    const image = await answer.blob();
    assert(image.size > 0, 'the picture is empty');

    return createImageBitmap(image, {
        'colorSpaceConversion': 'none',
        'premultiplyAlpha': is_mixed(name) ? 'premultiply' : 'none',
    });
}

function is_mixed(name: string): boolean {
    assert(name.length > 0, 'a picture has a name');

    return name.startsWith('strip-') && !name.endsWith('-relief');
}

function pause(milliseconds: number): Promise<void> {
    assert(milliseconds > 0, 'there is nothing to wait for');

    return new Promise((done) => { setTimeout(done, milliseconds); });
}
