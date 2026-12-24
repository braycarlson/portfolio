import { assert } from '@/utils/assert';

export function format_date(iso: string): string {
    assert(iso.length > 0, 'format_date received an empty string');

    const date = new Date(iso);
    assert(!isNaN(date.getTime()), `format_date received an invalid ISO string: ${iso}`);

    return date.toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
    });
}

export function format_size(kilobytes: number): string {
    assert(kilobytes >= 0, `format_size received a negative value: ${kilobytes}`);

    if (kilobytes < 1024) return kilobytes + ' KB';
    return (kilobytes / 1024).toFixed(1) + ' MB';
}
