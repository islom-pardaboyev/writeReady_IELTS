/** Whether this browser has seen the Mock Exam guide (src/components/writing/mock/MockTour.tsx). */

const SEEN_KEY = "writeready.mockTour.v1";

/** True when this browser has not seen the guide yet, on a screen wide enough for it. */
export function shouldShowMockTour(): boolean {
  if (!window.matchMedia("(min-width: 768px)").matches) return false;
  try {
    return localStorage.getItem(SEEN_KEY) === null;
  } catch {
    return false;
  }
}

export function markMockTourSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "seen");
  } catch {
    /* blocked storage: the guide shows again next time, which is harmless */
  }
}
