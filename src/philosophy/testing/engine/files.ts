import { assert } from '@/assert';

const FILES: Readonly<Record<string, string>> = import.meta.glob<string>('../sheets/*.webp', {
    eager: true,
    import: 'default',
    query: '?url',
});

export function find_file(name: string): string {
    assert(name.length > 0, 'a file has a name');

    const address = FILES[`../sheets/${name}.webp`];
    assert(address !== undefined, `there is no picture called ${name}`);

    return address;
}
