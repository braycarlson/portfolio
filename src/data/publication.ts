export interface Publication {
    authors: string;
    highlight: string;
    title: string;
    venue: string;
}

export const publications: readonly Publication[] = Object.freeze([
    {
        authors: 'Huang, S. Y.,',
        highlight: 'Carlson, B. L.',
        title: ', Mower, P. C., & Logue, D. M. (2023). Characterizing structural variation in the '
            + 'notes of Adelaide\'s warbler songs.',
        venue: 'International Bioacoustics Congress 2023, Sapporo, Japan.',
    },
    {
        authors: 'Martens, T., De Sousa Costa, A.,',
        highlight: 'Carlson, B. L.',
        title: ', & Tata, M. S. (2023). Using ANNs with acoustic reverberation to classify room '
            + 'size.',
        venue: 'Undergraduate Research Showcase 2023, Lethbridge, AB.',
    },
    {
        authors: 'Huang, S. Y.,',
        highlight: 'Carlson, B. L.',
        title: ', Mower, P. C., & Logue, D. M. (2023). Using automated classification to build a '
            + 'note library of Adelaide\'s warbler songs.',
        venue: 'Animal Behavior Society 2023, Portland, OR.',
    },
    {
        authors: 'Huang, S. Y.,',
        highlight: 'Carlson, B. L.',
        title: ', Mower, P. C., & Logue, D. M. (2023). Using AI to build a note library of '
            + 'Adelaide\'s warbler songs.',
        venue: 'Meeting of the Minds 2023, Lethbridge, AB.',
    },
    {
        authors: 'Huang, S. Y.,',
        highlight: 'Carlson, B. L.',
        title: ', Mower, P. C., & Logue, D. M. (2023). Using AI to build a note library of '
            + 'Adelaide\'s warbler songs.',
        venue: 'Women in STEM Conference 2023, Lethbridge, AB.',
    },
]);
