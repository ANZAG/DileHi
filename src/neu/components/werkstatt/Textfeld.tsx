import { forwardRef, type TextareaHTMLAttributes } from "react";
import { zeichenhinweis } from "@/lib/werkstatt";

/** Sagt unter einem Feld, wann es voll wird. Ohne den Hinweis schnitte der Browser eingefügten Text stillschweigend ab. */
export function Grenze({ wert, hoechstens }: { wert: string; hoechstens: number }) {
  return <small className="grenze" role="status">{zeichenhinweis(wert.length, hoechstens)}</small>;
}

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "maxLength"> & {
  value: string;
  onText: (neu: string) => void;
  hoechstens?: number;
};

/** Ein mehrzeiliges Feld, das mit dem Text wächst. */
export const Textfeld = forwardRef<HTMLTextAreaElement, Props>(function Textfeld({ value, onText, hoechstens = 4000, rows = 3, ...rest }, ref) {
  return (
    <>
      <textarea ref={ref} rows={rows} maxLength={hoechstens} value={value} style={{ minHeight: `calc(${rows * 1.45}em + 26px)` }} onChange={(e) => onText(e.target.value)} {...rest} />
      <Grenze wert={value} hoechstens={hoechstens} />
    </>
  );
});
