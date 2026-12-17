/**
 * Counts real seconds, not timer ticks.
 *
 * A browser slows setInterval down in a tab that is hidden (to once a minute
 * after a few minutes) and stops it while a laptop sleeps, so adding 1 per
 * tick loses time: a clock built that way runs slow whenever the student is
 * not looking at it. This reads the wall clock on every tick instead, and once
 * more the moment the page is shown again, and reports the whole seconds that
 * really went by since the last report.
 *
 * Returns a function that stops it.
 */
export function startRealTicker(onSeconds: (seconds: number) => void, everyMs = 1000): () => void {
  let last = Date.now();
  let carry = 0;
  const tick = () => {
    const now = Date.now();
    // A clock set backwards by the system adds nothing rather than taking time away.
    carry += Math.max(0, now - last);
    last = now;
    const whole = Math.floor(carry / 1000);
    if (whole > 0) {
      carry -= whole * 1000;
      onSeconds(whole);
    }
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') tick();
  };
  const id = window.setInterval(tick, everyMs);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    window.clearInterval(id);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
