import { assert } from '@/assert';
import type { Program } from '../sound/sound';

export async function load_program(id: string): Promise<Program> {
    assert(id.length > 0, 'the page id is empty');

    const program = (
        await load_safety(id) ?? await load_performance(id) ?? await load_experience(id)
    );

    assert(program !== null, `the program ${id} does not exist`);

    return program;
}

async function load_experience(id: string): Promise<Program | null> {
    assert(id.length > 0, 'the page id is empty');

    switch (id) {
        case 'biodigital-jazz':
            return (await import('./biodigital-jazz/cues')).PROGRAM;
        case 'nouns-and-verbs':
            return (await import('./nouns-and-verbs/cues')).PROGRAM;
        case 'opening':
            return (await import('./opening/cues')).PROGRAM;
        case 'simplicity-and-elegance':
            return (await import('./simplicity-and-elegance/cues')).PROGRAM;
        default:
            return null;
    }
}

async function load_performance(id: string): Promise<Program | null> {
    assert(id.length > 0, 'the page id is empty');

    switch (id) {
        case 'control-plane':
            return (await import('./control-plane/cues')).PROGRAM;
        case 'make-the-roads-bigger':
            return (await import('./make-the-roads-bigger/cues')).PROGRAM;
        case 'primary-colors':
            return (await import('./primary-colors/cues')).PROGRAM;
        case 'zero-copy':
            return (await import('./zero-copy/cues')).PROGRAM;
        default:
            return null;
    }
}

async function load_safety(id: string): Promise<Program | null> {
    assert(id.length > 0, 'the page id is empty');

    switch (id) {
        case 'assertions':
            return (await import('./assertions/cues')).PROGRAM;
        case 'dimensionality':
            return (await import('./dimensionality/cues')).PROGRAM;
        case 'explicit-limits':
            return (await import('./explicit-limits/cues')).PROGRAM;
        case 'logical-interfaces':
            return (await import('./logical-interfaces/cues')).PROGRAM;
        case 'power-of-ten':
            return (await import('./power-of-ten/cues')).PROGRAM;
        case 'static-memory-allocation':
            return (await import('./static-memory-allocation/cues')).PROGRAM;
        case 'zero-dependencies':
            return (await import('./zero-dependencies/cues')).PROGRAM;
        case 'zero-technical-debt':
            return (await import('./zero-technical-debt/cues')).PROGRAM;
        default:
            return null;
    }
}
