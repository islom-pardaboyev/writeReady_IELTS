/** Raw score (out of 40) to IELTS band tables, shared by the site's band calculator and the Mini App's. */
// Raw score (out of 40) to band: the first row where raw >= min.
export const LISTENING: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1], [0, 0]];
export const READING_ACADEMIC: [number, number][] = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5], [2, 2], [1, 1], [0, 0]];
export const READING_GENERAL: [number, number][] = [[40, 9], [39, 8.5], [37, 8], [36, 7.5], [34, 7], [32, 6.5], [30, 6], [27, 5.5], [23, 5], [19, 4.5], [15, 4], [12, 3.5], [9, 3], [6, 2.5], [3, 2], [1, 1], [0, 0]];

export const toBand = (table: [number, number][], raw: number) => (table.find(([min]) => raw >= min) ?? [0, 0])[1];

/** The overall band: the four skills' average, rounded the IELTS way (.25 up to .5, .75 up to the next band, .125 down). */
export const overallBand = (avg: number): number => Math.round(avg * 2) / 2;
