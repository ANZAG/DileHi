import { MutationObserver } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { neuerAbfrageClient } from "@/lib/abfragen";

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast }));

const scheitern = () => Promise.reject({ message: "Netz weg" });

beforeEach(() => {
  toast.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("Gescheiterte Änderungen", () => {
  const aendern = (rest: object) =>
    new MutationObserver(neuerAbfrageClient(), { mutationFn: scheitern, ...rest }).mutate().catch(() => undefined);

  it("meldet jede, auch ohne eigene Überschrift", async () => {
    await aendern({});
    await aendern({ meta: { fehler: "Nicht gespeichert" }, onError: () => undefined });
    expect(toast.mock.calls.map(([m]) => [m.title, m.description])).toEqual([
      ["Das hat nicht geklappt", "Netz weg"],
      ["Nicht gespeichert", "Netz weg"],
    ]);
  });

  it("überlässt die Meldung, wer sie selbst übernimmt", async () => {
    await aendern({ onError: () => undefined });
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("Gescheiterte Abfragen", () => {
  const laden = async (anzahl: number, rest: object = {}) => {
    const client = neuerAbfrageClient();
    await Promise.all(Array.from({ length: anzahl }, (_, i) =>
      client.fetchQuery({ queryKey: ["x", i], queryFn: scheitern, retry: false, ...rest }).catch(() => undefined)));
  };

  it("meldet im Mitgliederbereich einmal, auch wenn mehrere scheitern", async () => {
    window.history.pushState({}, "", "/intern/forum");
    await laden(3);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it("schweigt auf der Website und wo die Stelle den Fehler selbst zeigt", async () => {
    window.history.pushState({}, "", "/intern");
    await laden(1, { meta: { zeigtFehlerSelbst: true } });
    window.history.pushState({}, "", "/");
    await laden(1);
    expect(toast).not.toHaveBeenCalled();
  });
});
