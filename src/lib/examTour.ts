/** Whether this browser has seen a writing mode's (or the dashboard's) guide (src/components/writing/exam/ExamTour.tsx). */

export type TourMode = "mock" | "practice" | "quick" | "relax" | "dashboard";

// Mock keeps the key it had before the other modes got guides, so a student
// who has seen it is not shown it again.
const key = (mode: TourMode) => (mode === "mock" ? "writeready.mockTour.v1" : `writeready.tour.${mode}.v1`);

/** True when this browser has not seen the guide yet, on a screen wide enough for it. */
export function shouldShowTour(mode: TourMode): boolean {
  if (!window.matchMedia("(min-width: 768px)").matches) return false;
  try {
    return localStorage.getItem(key(mode)) === null;
  } catch {
    return false;
  }
}

export function markTourSeen(mode: TourMode) {
  try {
    localStorage.setItem(key(mode), "seen");
  } catch {
    /* blocked storage: the guide shows again next time, which is harmless */
  }
}
