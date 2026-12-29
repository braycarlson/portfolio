import { afterEach, describe, expect, test, vi } from 'bun:test';
import { nextTick } from 'vue';
import { use_spotify } from '../use_spotify';
import { close_browser, open_browser, visit } from './browser';

const POLL_MS = 30_000;

function create_song(): Response {
    return Response.json({
        album: 'Album',
        art: 'https://example.com/art.jpg',
        artist: 'Artist',
        playing: true,
        track: 'Song',
        url: 'https://example.com/song',
    });
}

afterEach(() => {
    close_browser();
});

describe('use_spotify', () => {
    test('a hidden tab sends no request until it is visible', async () => {
        const { requests, tab } = open_browser([create_song()]);
        tab.hide();

        const { leave, state } = visit(use_spotify);
        await Bun.sleep(0);

        expect(requests).toHaveLength(0);

        tab.show();
        await Bun.sleep(0);

        expect(requests).toHaveLength(1);
        expect(state.track.value?.track).toBe('Song');

        tab.hide();
        await Bun.sleep(0);

        expect(requests).toHaveLength(1);

        leave();
        await Bun.sleep(0);
    });

    test('a request is sent at intervals of 30 seconds', async () => {
        vi.useFakeTimers();

        const { requests } = open_browser([create_song(), create_song(), create_song()]);
        const { leave } = visit(use_spotify);
        await nextTick();

        expect(requests).toHaveLength(1);

        vi.advanceTimersByTime(POLL_MS - 1);

        expect(requests).toHaveLength(1);

        vi.advanceTimersByTime(1);

        expect(requests).toHaveLength(2);

        vi.advanceTimersByTime(POLL_MS);

        expect(requests).toHaveLength(3);

        leave();
        await nextTick();

        vi.advanceTimersByTime(POLL_MS * 2);

        expect(requests).toHaveLength(3);
    });

    test('no request is sent after the component is unmounted', async () => {
        const { requests, tab } = open_browser([create_song()]);
        const { leave } = visit(use_spotify);
        await Bun.sleep(0);

        expect(requests).toHaveLength(1);

        leave();
        await Bun.sleep(0);

        tab.hide();
        tab.show();
        await Bun.sleep(0);

        expect(requests).toHaveLength(1);
    });
});
