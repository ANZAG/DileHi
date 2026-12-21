import { describe, expect, it } from "vitest";
import { weiterNachAnmeldung } from "@/lib/weiter";

describe("weiterNachAnmeldung", () => {
  it("führt zurück zur Zustimmung für Claude", () => {
    const ziel = "/oauth/zustimmung?authorization_id=abc";
    expect(weiterNachAnmeldung(`?weiter=${encodeURIComponent(ziel)}`)).toBe(ziel);
  });

  it("lässt keine fremde Seite zu", () => {
    expect(weiterNachAnmeldung("?weiter=//fremd.de")).toBe("/intern");
    expect(weiterNachAnmeldung("?weiter=/\\fremd.de")).toBe("/intern");
    expect(weiterNachAnmeldung("?weiter=https://fremd.de")).toBe("/intern");
    expect(weiterNachAnmeldung("")).toBe("/intern");
  });
});
