import { fireEvent, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useEscape } from "@/hooks/useEscape";

describe("useEscape", () => {
  it("schließt nur, solange etwas offen ist", () => {
    const schliesse = vi.fn();
    const { rerender } = renderHook(({ offen }) => useEscape(offen, schliesse), {
      initialProps: { offen: false },
    });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(schliesse).not.toHaveBeenCalled();

    rerender({ offen: true });
    fireEvent.keyDown(window, { key: "Enter" });
    expect(schliesse).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(schliesse).toHaveBeenCalledTimes(1);
  });

  it("lässt die Taste dem Fenster darüber, wenn es sie verbraucht hat", () => {
    const schliesse = vi.fn();
    renderHook(() => useEscape(true, schliesse));
    const taste = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    taste.preventDefault();
    window.dispatchEvent(taste);
    expect(schliesse).not.toHaveBeenCalled();
  });
});
