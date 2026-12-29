import { describe, expect, it } from "vitest";
import { buchWartet } from "../../supabase/functions/_shared/buchabgabe";

describe("buchWartet", () => {
  const FRUEH = "2026-12-21T20:00:00+00:00", SPAET = "2026-12-21T21:00:00+00:00";

  it("wartet, sobald das Buch abgegeben ist", () => {
    expect(buchWartet({ finish_requested_at: FRUEH, finish_failed_at: null })).toBe(true);
    expect(buchWartet({ finish_requested_at: null, finish_failed_at: null })).toBe(false);
  });

  it("wartet nach einem Fehler erst wieder, wenn es noch einmal abgegeben wurde", () => {
    expect(buchWartet({ finish_requested_at: FRUEH, finish_failed_at: SPAET })).toBe(false);
    expect(buchWartet({ finish_requested_at: SPAET, finish_failed_at: FRUEH })).toBe(true);
  });
});
