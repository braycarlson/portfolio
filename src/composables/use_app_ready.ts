import { ref, readonly } from 'vue';
import portrait_url from '@/assets/images/brayden_avatar.jpg';

const ready = ref(false);

const DISPLAY_MS_MIN = 600;

const initialized = ref(false);

async function initialize(): Promise<void> {
    if (initialized.value) return;
    initialized.value = true;

    const minimum = new Promise<void>((resolve) => {
        setTimeout(resolve, DISPLAY_MS_MIN);
    });

    const fonts = document.fonts.ready;

    const portrait = new Promise<void>((resolve) => {
        const img = new Image();
        img.addEventListener('load', () => resolve());
        img.addEventListener('error', () => resolve());
        img.src = portrait_url;
    });

    await Promise.all([minimum, fonts, portrait]);

    ready.value = true;
}

initialize();

export function use_app_ready(): { ready: Readonly<typeof ready> } {
    return { ready: readonly(ready) };
}
