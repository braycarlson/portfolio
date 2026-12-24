import { assert } from '@/utils/assert';

const LANG_COLORS: Readonly<Record<string, string>> = Object.freeze({
    'C': '#555555',
    'C++': '#f34b7d',
    'Elixir': '#6e4a7e',
    'Go': '#00add8',
    'JavaScript': '#f1e05a',
    'Jupyter Notebook': '#da5b0b',
    'Kotlin': '#a97bff',
    'Lua': '#000080',
    'MATLAB': '#e16737',
    'PHP': '#4f5d95',
    'Python': '#3572a5',
    'Rust': '#dea584',
    'TypeScript': '#3178c6',
    'Vue': '#41b883',
    'Zig': '#ec915c',
});

const FALLBACK_COLOR = 'oklch(0.97 0 0 / 0.3)';
const UNKNOWN_COLOR = 'oklch(0.97 0 0 / 0.4)';

export function lang_color(language: string | null): string {
    assert(language !== '', 'lang_color received an empty language');

    if (!language) return FALLBACK_COLOR;
    return LANG_COLORS[language] || UNKNOWN_COLOR;
}
