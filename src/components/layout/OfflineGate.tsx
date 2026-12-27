import { useEffect, useState } from "react";
import { StateScreen } from "@/components/layout/StateScreen";
import concerned from "@/assets/people/concerned.svg";

/**
 * Closes the app while the device is off the network.
 *
 * Nothing here works without a connection: the prompts, the marking and every
 * essay live on the server, so a visitor left poking at a cached shell would
 * only find things failing one at a time. This says the one true thing instead
 * and waits.
 *
 * It covers the app rather than replacing it. The routes underneath stay
 * mounted, so a half written essay is still in the editor when the connection
 * comes back and this screen closes over it.
 *
 * `navigator.onLine` can only be trusted in one direction: false means there
 * is no network at all, while true only means something is plugged in. So the
 * screen opens on false, and Try again settles the other direction by actually
 * asking the network for a file.
 */
export function OfflineGate() {
  const [offline, setOffline] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkFailed, setCheckFailed] = useState(false);

  useEffect(() => {
    const goOnline = () => {
      setOffline(false);
      setCheckFailed(false);
    };
    const goOffline = () => setOffline(true);

    // Read here rather than in useState: the connection can drop between the
    // first render and this effect, and this way the events are already
    // attached when we look.
    setOffline(!navigator.onLine);

    // Fetch the drawing while there is still a network to fetch it from.
    new Image().src = concerned;

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  if (!offline) return null;

  const retry = async () => {
    setChecking(true);
    setCheckFailed(false);
    try {
      // The query string keeps this out of the service worker's precache, so
      // it is a real trip to the network and not a file we already hold.
      await fetch(`/logo.svg?ping=${Date.now()}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      });
      setOffline(false);
    } catch {
      setCheckFailed(true);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="No internet connection"
      className="fixed inset-0 z-[1000] overflow-y-auto bg-[var(--bg-base)]"
    >
      <StateScreen
        art={concerned}
        field="bg-field-lilac"
        title="You are"
        marked="offline."
        lead="WriteReady needs an internet connection to load prompts, save your writing and mark it. Reconnect and this screen closes by itself."
        helpNote="once you are back online."
      >
        <button
          type="button"
          onClick={retry}
          disabled={checking}
          className="mt-8 inline-flex min-h-12 w-full max-w-[280px] items-center justify-center gap-2 rounded-full bg-[var(--ink-blue-solid)] px-8 text-[0.9375rem] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-base)] sm:w-auto"
        >
          {checking ? "Checking…" : "Try again"}
        </button>

        <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm text-[var(--text-secondary)]">
          {checkFailed ? "Still no connection. Check your Wi-Fi or mobile data." : ""}
        </p>
      </StateScreen>
    </div>
  );
}
