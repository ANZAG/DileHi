import { nachMuster } from "@/lib/datumsmuster";
import type { AllergyNote, CateringDay } from "@/neu/components/evaluation/EvalCatering";
import type { HelperTaskResult } from "@/neu/components/evaluation/EvalHelperTasks";
import { portionenVon, type Mahlzeit } from "@/neu/components/kueche/kueche";
import Zettel from "./Zettel";

const tag = (t: string) => nachMuster(t, "EEEE, d. MMMM");
const art = (d: string) => (d === "—" ? "ohne Angabe" : /keine einschr/i.test(d) ? "ohne Einschränkung" : d.toLowerCase());

/** Alles, was die Küche wissen muss, auf einem Blatt. */
export default function Kuechenzettel({ titel, essen, helfer, mahlzeiten }: {
  titel?: string;
  essen: { days: CateringDay[]; allergies: AllergyNote[] };
  helfer: HelperTaskResult[];
  mahlzeiten: Mahlzeit[];
}) {
  return (
    <Zettel name="Küchenzettel" hinweis="Essen, Personen je Tag, Allergien und wer hilft" titel={titel} abschnitte={[
      ["Personen je Tag", essen.days.map((d) => `${tag(d.day)}: ${d.total} (${Object.entries(d.byDiet).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${art(k)}`).join(", ")})`)],
      ["Essen", mahlzeiten.filter((m) => m.gericht).map((m) => `${nachMuster(m.tag, "EEEE")}, ${m.art}: ${m.gericht} (${portionenVon(m, essen.days)} Portionen)`)],
      ["Allergien und Unverträglichkeiten", essen.allergies.map((a) => `${a.name}: ${a.text}`)],
      ["Wer hilft", helfer.map((h) => `${h.label}: ${h.names.join(", ") || "noch niemand"}`)],
    ]} />
  );
}
