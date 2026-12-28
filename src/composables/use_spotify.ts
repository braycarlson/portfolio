import { onMounted, onUnmounted, ref, shallowRef, watch } from 'vue';
import { assert } from '@/assert';

export interface NowPlaying {
    album: string;
    art: string;
    artist: string;
    playing: boolean;
    track: string;
    url: string;
}

const ENDPOINT = import.meta.env.VITE_SPOTIFY_API_URL ?? '/api/spotify/now-playing';
const POLL_INTERVAL_MS = 30_000;

const data = shallowRef<NowPlaying | null>(null);
const loading = ref(true);
const subscribers = ref(0);

const timer = shallowRef<ReturnType<typeof setInterval> | null>(null);

function is_now_playing(value: unknown): value is NowPlaying {
    assert(value !== undefined, 'is_now_playing received no value');

    if (typeof value !== 'object') return false;
    if (value === null) return false;

    const candidate = value as Record<string, unknown>;

    return (
        typeof candidate.track === 'string' &&
        typeof candidate.artist === 'string' &&
        typeof candidate.album === 'string'
    );
}

async function poll(): Promise<void> {
    if (document.hidden) return;

    try {
        const response = await fetch(ENDPOINT);

        if (!response.ok) return;

        const result: unknown = await response.json();

        if (!is_now_playing(result)) return;

        data.value = result.track ? result : null;
    } catch {
        data.value = null;
    } finally {
        loading.value = false;
    }
}

watch(subscribers, (count) => {
    if (count > 0) {
        if (timer.value) return;

        poll();
        timer.value = setInterval(poll, POLL_INTERVAL_MS);
        document.addEventListener('visibilitychange', poll);
    } else {
        if (!timer.value) return;

        clearInterval(timer.value);
        timer.value = null;
        document.removeEventListener('visibilitychange', poll);
    }
});

export function use_spotify(): {
    loading: typeof loading;
    track: typeof data;
} {
    onMounted(() => {
        subscribers.value++;
    });

    onUnmounted(() => {
        subscribers.value = Math.max(0, subscribers.value - 1);
    });

    return { loading, track: data };
}
