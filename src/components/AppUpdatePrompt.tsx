import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useArbeitLaeuft } from "@/lib/nichtStoeren";

/**
 * Meldet eine neue Fassung und lädt sie auf Zuruf.
 *
 * Der Service Worker übernimmt nicht von selbst, sonst tauschte er die
 * Anwendung mitten im Tippen aus. Festhalten darf er die alte Fassung aber auch
 * nicht: Der Deploy löscht ihre Dateien, und die offene Seite fände ihre
 * Programmteile nicht mehr.
 */
export default function AppUpdatePrompt() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const arbeitLaeuft = useArbeitLaeuft();

  useEffect(() => {
    if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;

    let registration: ServiceWorkerRegistration | undefined;

    const check = (reg: ServiceWorkerRegistration) => {
      if (reg.waiting) setWaiting(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener("statechange", () => {
          // "installed" bei vorhandenem Controller heisst: Es gibt eine neue
          // Fassung, die alte laeuft noch.
          if (next.state === "installed" && navigator.serviceWorker.controller) setWaiting(next);
        });
      });
    };

    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        registration = reg;
        check(reg);
        // Stündlich nachsehen – sonst merkt eine tagelang offene Seite nichts.
        const timer = setInterval(() => reg.update().catch(() => undefined), 60 * 60 * 1000);
        return () => clearInterval(timer);
      })
      .catch(() => undefined);

    // Nach dem Wechsel einmal neu laden, damit alle Teile zusammenpassen –
    // nicht aber beim ersten Besuch: Dort meldet auch clients.claim einen
    // Wechsel, und die Seite kam ohnehin frisch vom Server.
    let hatteSteuerung = !!navigator.serviceWorker.controller;
    let reloading = false;
    const onChange = () => {
      if (!hatteSteuerung) {
        hatteSteuerung = true;
        return;
      }
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onChange);

    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", onChange);
      void registration;
    };
  }, []);

  // Während einer langen Arbeit wartet die Meldung: „Jetzt laden“ bräche sie ab.
  if (!waiting || arbeitLaeuft) return null;

  return (
    <div className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:w-80 z-50 rounded-lg border bg-card shadow-lg p-4">
      <p className="text-sm font-medium">Neue Fassung verfügbar</p>
      <p className="text-xs text-muted-foreground mt-0.5">
        Es gibt eine Aktualisierung. Ungespeicherte Eingaben gehen dabei verloren.
      </p>
      <div className="flex gap-2 mt-3">
        <Button size="sm" onClick={() => waiting.postMessage("uebernehmen")}>
          <RefreshCw size={14} className="mr-1" /> Jetzt laden
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setWaiting(null)}>
          Später
        </Button>
      </div>
    </div>
  );
}
