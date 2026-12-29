// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { PASSWORT_LAENGE } from "../lib/passwort";

it("Anzeige und Anmeldung verlangen dieselbe Mindestlänge für Passwörter", () => {
  const ablauf = readFileSync(".github/workflows/supabase.yml", "utf-8");
  expect(/password_min_length: (\d+)/.exec(ablauf)?.[1]).toBe(String(PASSWORT_LAENGE));
});
