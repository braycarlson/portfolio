import { useStorage, type RemovableRef } from '@vueuse/core';

const STORAGE_KEY = 'stories-sound';

export function use_sound_choice(): RemovableRef<boolean> {
    return useStorage(STORAGE_KEY, false, undefined, { 'writeDefaults': false });
}
