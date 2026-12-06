import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Beschriftung und Feld gehören zusammen (components/ui/feld.tsx). */
describe("Feld", () => {
  it("verknüpft Beschriftung und Eingabefeld", () => {
    render(<Feld label="Betrag in €"><Input /></Feld>);
    expect(screen.getByLabelText("Betrag in €").tagName).toBe("INPUT");
  });

  it("behält eine vorhandene Kennung", () => {
    render(<Feld label="Name"><Input id="eigene" /></Feld>);
    expect(screen.getByLabelText("Name").id).toBe("eigene");
  });

  it("bei einer Auswahlliste trägt die Schaltfläche den Namen", () => {
    render(
      <Feld label="Art">
        <Select value="a">
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="a">A</SelectItem></SelectContent>
        </Select>
      </Feld>,
    );
    expect(screen.getByLabelText("Art").getAttribute("role")).toBe("combobox");
  });
});
