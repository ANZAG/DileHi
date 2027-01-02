import BildFeld from "./BildFeld";
import QuelltextFeld from "./QuelltextFeld";

/**
 * Das Bildfeld: Auswahl aus der Bilderverwaltung plus Hochladen – eine neue
 * Seite braucht auch neue Bilder.
 */
export const bildFeld = {
  type: "custom" as const,
  label: "Bild",
  render: ({ value, onChange, readOnly }: {
    value: string; onChange: (v: string) => void; readOnly?: boolean;
  }) => <BildFeld value={value} onChange={onChange} readOnly={readOnly} seitentitel="Seiten" />,
};

/** Fliesstext mit Umschalter auf Quelltext. */
export const textFeld = {
  type: "custom" as const,
  label: "Text",
  render: ({ value, onChange, readOnly }: {
    value: unknown; onChange: (v: unknown) => void; readOnly?: boolean;
  }) => <QuelltextFeld value={value} onChange={onChange} readOnly={readOnly} />,
};
