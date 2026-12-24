import { assert } from '@/utils/assert';
import { SAMPLE_RATE } from './samples';

export interface Devices {
    readonly create_buffer: (options: AudioBufferOptions) => AudioBuffer;
    readonly create_context: () => AudioContext;
    readonly create_worker: () => Worker;
}

function create_buffer(options: AudioBufferOptions): AudioBuffer {
    assert(options.length > 0, 'a recording is never empty');

    return new AudioBuffer(options);
}

function create_context(): AudioContext {
    return new AudioContext({ 'latencyHint': 'balanced', 'sampleRate': SAMPLE_RATE });
}

function create_worker(): Worker {
    return new Worker(new URL('./bank.worker.ts', import.meta.url), { type: 'module' });
}

export const DEVICES: Devices = Object.freeze({ create_buffer, create_context, create_worker });
