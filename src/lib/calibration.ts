/**
 * The one public accuracy figure: the scorer run on essays that already had
 * real IELTS bands. The FAQ and the guide pages both quote it from here, so
 * they can never disagree. Change it only after a new calibration run.
 */
export const CALIBRATION = { essays: 18, exact: 10, withinHalf: 17 } as const;
