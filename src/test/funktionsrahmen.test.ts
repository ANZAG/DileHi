import { describe, expect, it } from "vitest";
import { fehlertext } from "../../supabase/functions/_shared/http";
import { eineMinute } from "../../supabase/functions/_shared/merken";
import { geheimnisStimmt } from "../../supabase/functions/_shared/zugang";

/** Die gemeinsamen Bausteine der Edge Functions (supabase/functions/_shared). */

describe("fehlertext", () => {
  it("liest die Meldung auch aus Fehlern der Datenbank", () => {
    expect(fehlertext(new Error("a"))).toBe("a");
    expect(fehlertext({ code: "23505", message: "doppelt" })).toBe("doppelt");
  });
  it("sagt ohne Meldung wenigstens, dass etwas schiefging", () => {
    expect(fehlertext(undefined)).toBe("Unbekannter Fehler");
    expect(fehlertext({ message: "" })).toBe("Unbekannter Fehler");
  });
});

describe("geheimnisStimmt", () => {
  it("nimmt nur genau das hinterlegte Geheimnis", () => {
    expect(geheimnisStimmt("abc", "abc")).toBe(true);
    for (const falsch of ["abd", "ab", "abcd", "", null, undefined, 1]) expect(geheimnisStimmt(falsch, "abc")).toBe(false);
  });
  it("lässt niemanden durch, solange keines hinterlegt ist", () => {
    expect(geheimnisStimmt("", "")).toBe(false);
    expect(geheimnisStimmt(undefined, undefined)).toBe(false);
  });
});

describe("eineMinute", () => {
  it("lädt je Schlüssel einmal und merkt sich keinen Fehler", async () => {
    let geladen = 0;
    const lies = eineMinute(async (key) => {
      geladen++;
      if (geladen === 1) throw new Error("kurz weg");
      return key;
    });
    await expect(lies("a")).rejects.toThrow("kurz weg");
    expect([await lies("a"), await lies("a"), await lies("b")]).toEqual(["a", "a", "b"]);
    expect(geladen).toBe(3);
  });
});
