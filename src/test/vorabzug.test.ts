import { describe, it, expect, afterEach } from "vitest";
import { vorabzug } from "@/lib/vorabzug";

/**
 * Der Stand vom Bauen (`#vorab`), mit dem die Seite beginnt, statt
 * erst die Vorgaben zu zeigen. Fehlt er oder ist er kaputt, gilt er als
 * nicht da – die Seite fragt dann selbst nach.
 */
describe("vorabzug", () => {
  const einsetzen = (text: string) => {
    document.body.innerHTML = '<script type="application/json" id="vorab"></script>';
    document.getElementById("vorab")!.textContent = text;
  };
  afterEach(() => { document.body.innerHTML = ""; });

  it("liefert den Stand vom Bauen", () => {
    einsetzen('{"branding":{"org_name":"Beispielverein"},"menue":{"zeilen":[],"seiten":{}}}');
    expect(vorabzug()?.branding?.org_name).toBe("Beispielverein");
    expect(vorabzug()).toBe(vorabzug());
  });

  it("gibt ohne oder mit unbrauchbarem Stand nichts zurück", () => {
    expect(vorabzug()).toBeNull();
    for (const text of ["kaputt", '"nur Text"', ""]) {
      einsetzen(text);
      expect(vorabzug(), text).toBeNull();
    }
  });
});
