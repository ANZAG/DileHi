import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

function zeige(ebene?: 2 | 3) {
  render(
    <Accordion type="single">
      <AccordionItem value="a">
        <AccordionTrigger ebene={ebene}>Satzung</AccordionTrigger>
        <AccordionContent>Inhalt</AccordionContent>
      </AccordionItem>
    </Accordion>,
  );
}

/** Überschriftenebene der Abschnittsköpfe (components/ui/accordion.tsx). */
describe("AccordionTrigger", () => {
  it("bleibt ohne Angabe eine h3", () => {
    zeige();
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("Satzung");
  });

  it("wird mit ebene=2 eine h2, der Knopf darin bleibt", () => {
    zeige(2);
    const kopf = screen.getByRole("heading", { level: 2 });
    expect(kopf).toHaveTextContent("Satzung");
    expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
    expect(kopf.querySelector("button")).not.toBeNull();
  });
});
