import { spyOn } from 'bun:test';
import { assert } from '@/assert';
import { Gpu } from '../engine/gpu';
import { Library } from '../engine/library';
import { Pace } from '../engine/pace';

const CONTEXT: ProxyHandler<object> = Object.freeze({ get: answer });

function answer(context: object, name: string | symbol): unknown {
    assert(context !== null, 'the context is null');
    assert(typeof name === 'string', 'the property name is not a string');

    if (Object.hasOwn(context, name)) return Reflect.get(context, name);
    if (name === 'isContextLost') return is_lost;

    return name === name.toUpperCase() ? 1 : create_nothing;
}

function create_nothing(): object {
    return {};
}

function is_lost(): boolean {
    return false;
}

function open_file(address: string, missing: ReadonlySet<string>): Promise<Response> {
    assert(address.startsWith('/'), 'the file address is not an absolute path');
    assert(missing !== null, 'the set of missing files is null');

    const lost = [...missing].some((ending) => address.endsWith(ending));

    return Promise.resolve(lost
        ? new Response(null, { status: 404 })
        : new Response(Bun.file(address)));
}

function run_at_once<Result>(work: () => Result): Promise<Result> {
    assert(typeof work === 'function', 'the work callback is not a function');

    return Promise.resolve().then(work);
}

export function create_context(answers: Readonly<Record<string, unknown>>): WebGL2RenderingContext {
    assert(answers !== null, 'the answers of the context are null');

    return new Proxy(answers, CONTEXT) as unknown as WebGL2RenderingContext;
}

export function create_gpu(answers: Readonly<Record<string, unknown>> = {}): Gpu {
    assert(!Object.hasOwn(answers, 'canvas'), 'the answers contain an unexpected canvas');

    return new Gpu(create_context(answers));
}

export function create_library(gpu = create_gpu()): Library {
    assert(!gpu.gl.isContextLost(), 'the WebGL context is lost');

    open_files();
    spyOn(Pace.prototype, 'run').mockImplementation(run_at_once);

    return new Library(gpu, null);
}

export function open_files(missing: ReadonlySet<string> = new Set()): void {
    assert(missing !== null, 'the set of missing files is null');

    spyOn(globalThis, 'fetch').mockImplementation(((address: string) => (
        open_file(address, missing)
    )) as typeof fetch);
}
