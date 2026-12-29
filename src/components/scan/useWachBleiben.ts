import { useEffect } from "react";

/**
 * Hält den Bildschirm an, solange fotografiert oder verarbeitet wird. Der
 * Browser gibt die Sperre beim Wechsel der App von selbst frei, deshalb wird
 * sie danach neu geholt.
 */
export function useWachBleiben(an: boolean) {
  useEffect(() => {
    if (!an || !("wakeLock" in navigator)) return;
    let aktiv = true;
    let sperre: WakeLockSentinel | null = null;
    const holen = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const neu = await navigator.wakeLock.request("screen");
        if (aktiv) sperre = neu;
        else void neu.release();
      } catch { /* etwa im Stromsparmodus: dann ohne */ }
    };
    void holen();
    document.addEventListener("visibilitychange", holen);
    return () => {
      aktiv = false;
      document.removeEventListener("visibilitychange", holen);
      void sperre?.release().catch(() => undefined);
    };
  }, [an]);
}
