import { assert } from '@/assert';

const FILES: Readonly<Record<string, string>> = import.meta.glob<string>('../sheets/*.webp', {
    eager: true,
    import: 'default',
    query: '?url',
});

export function find_file(name: string): string {
    assert(name.length > 0, 'the file name is empty');

    const address = FILES[`../sheets/${name}.webp`];
    assert(address !== undefined, `the picture ${name} does not exist`);

    return address;
}
