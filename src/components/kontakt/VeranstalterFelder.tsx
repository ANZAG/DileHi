import { useEffect, useRef, useState } from "react";
import { Haken } from "@/components/ui/haken";
import Datenschutzhinweis from "@/components/kontakt/Datenschutzhinweis";
import { supabase } from "@/integrations/supabase/client";
import { sendeKontaktnachricht } from "@/daten/website";
import { useToast } from "@/hooks/use-toast";
import { useSprache } from "@/hooks/useSprache";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useKategorien } from "@/hooks/useKategorien";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const BESUCHERZAHLEN = ["bis 100", "100–500", "500–1000", "über 1000"];
/**
 * Zur Auswahl der Zeit stehen die gepflegten Kategorien des Vereins und diese
 * zwei Antworten, die immer passen.
 */
const IMMER_DABEI = ["Mehrere", "Offen"];

// Was in der Auswahl steht und was in der Mail landet, ist nicht dasselbe:
// Gezeigt wird die Beschriftung in der Sprache der Seite (texte.ts,
// `auswahl`), gemailt der deutsche Wert – die Anfrage liest der Vorstand.

const LEER = {
  name: "", organisation: "", email: "", eventType: "",
  date: "", location: "", visitors: "", epoch: "", message: "",
};

/**
 * Das Anfrageformular für Veranstalter – auf der Seite „Für Veranstalter“ und
 * als Baustein im Seiteneditor.
 *
 * Die Anfrage landet bewusst in derselben Tabelle wie eine Kontaktnachricht:
 * Für den Vorstand ist beides Post, die im Verwaltungsbereich beantwortet
 * werden will.
 */
export default function VeranstalterFelder() {
  const { toast } = useToast();
  const { t } = useSprache();
  const kategorien = useKategorien();
  const epochen = [...kategorien.map((k) => k.label), ...IMMER_DABEI];
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(LEER);
  const [gesendet, setGesendet] = useState(false);
  const bestaetigung = useRef<HTMLHeadingElement>(null);

  // Eine kurze Meldung verschwindet nach Sekunden, das geleerte Formular sieht
  // dann aus, als sei nichts passiert. Die Bestätigung bleibt stehen, und der
  // Fokus geht dorthin, weil der Knopf, auf dem er lag, verschwindet.
  useEffect(() => {
    if (gesendet) bestaetigung.current?.focus();
  }, [gesendet]);

  const handleChange = (field: keyof typeof LEER, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.organisation || !form.email) {
      toast({ title: t.pflichtfelder, variant: "destructive" });
      return;
    }
    setLoading(true);
    const messageText = [
      `Name: ${form.name}`,
      `Organisation: ${form.organisation}`,
      `Art: ${form.eventType}`,
      `Datum: ${form.date}`,
      `Ort: ${form.location}`,
      form.visitors ? `Besucherzahl: ${form.visitors}` : null,
      form.epoch ? `Epoche: ${form.epoch}` : null,
      form.message ? `Nachricht: ${form.message}` : null,
    ].filter(Boolean).join("\n");

    const error = await sendeKontaktnachricht({
      name: form.name.trim().slice(0, 100),
      email: form.email.trim().slice(0, 255),
      message: messageText.slice(0, 5000),
    }).then(() => null, (err: unknown) => err);
    // Ohne Warten: Die Anfrage steht bereits in der Datenbank und ist in der
    // Verwaltung sichtbar, auch wenn die Mail scheitert.
    supabase.functions.invoke("notify-contact", {
      body: { name: form.name.trim(), email: form.email.trim(), message: messageText },
    }).catch(() => undefined);

    setLoading(false);
    if (error) {
      toast({ title: t.fehlerBeimSenden, variant: "destructive" });
    } else {
      setForm(LEER);
      setGesendet(true);
    }
  };

  if (gesendet) {
    return (
      <div className="text-center py-8">
        <Haken kreis size={48} className="text-primary mx-auto mb-4" />
        <h2 ref={bestaetigung} tabIndex={-1} className="font-serif text-2xl font-bold mb-2 outline-none">{t.anfrageGesendet}</h2>
        <p className="text-muted-foreground">{t.wirMeldenUns}</p>
        <Button type="button" variant="outline" className="mt-6" onClick={() => setGesendet(false)}>
          {t.weitereAnfrage}
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <p className="text-xs text-muted-foreground">{t.pflichtHinweis}</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Feld id="anfrage-name" label={`${t.name} *`}>
          <Input id="anfrage-name" autoComplete="name" value={form.name} onChange={(e) => handleChange("name", e.target.value)} required maxLength={100} />
        </Feld>
        <Feld id="anfrage-organisation" label={`${t.organisation} *`}>
          <Input id="anfrage-organisation" autoComplete="organization" value={form.organisation} onChange={(e) => handleChange("organisation", e.target.value)} required maxLength={200} />
        </Feld>
        <Feld id="anfrage-email" label={`${t.email} *`}>
          <Input id="anfrage-email" type="email" autoComplete="email" value={form.email} onChange={(e) => handleChange("email", e.target.value)} required maxLength={255} />
        </Feld>
        <Feld id="anfrage-art" label={t.artDerVeranstaltung}>
          <Input id="anfrage-art" value={form.eventType} onChange={(e) => handleChange("eventType", e.target.value)} maxLength={200} />
        </Feld>
        <Feld id="anfrage-datum" label={t.datumZeitraum}>
          <Input id="anfrage-datum" value={form.date} onChange={(e) => handleChange("date", e.target.value)} maxLength={100} />
        </Feld>
        <Feld id="anfrage-ort" label={t.ortDerVeranstaltung}>
          <Input id="anfrage-ort" value={form.location} onChange={(e) => handleChange("location", e.target.value)} maxLength={200} />
        </Feld>
        <Feld id="anfrage-besucher" label={t.besucherzahl}>
          <Auswahl
            id="anfrage-besucher" wert={form.visitors}
            setze={(v) => handleChange("visitors", v)}
            werte={BESUCHERZAHLEN}
          />
        </Feld>
        <Feld id="anfrage-zeit" label={t.zeitOderThema}>
          <Auswahl
            id="anfrage-zeit" wert={form.epoch}
            setze={(v) => handleChange("epoch", v)}
            werte={epochen}
          />
        </Feld>
      </div>
      <Feld id="anfrage-nachricht" label={t.weitereInformationen}>
        <Textarea id="anfrage-nachricht" value={form.message} onChange={(e) => handleChange("message", e.target.value)} rows={4} maxLength={5000} />
      </Feld>
      <Button type="submit" disabled={loading} className="w-full md:w-auto">
        {loading ? t.wirdGesendet : t.anfrageSenden}
      </Button>
      <Datenschutzhinweis text={t.datenschutzAnfrage} />
    </form>
  );
}

function Feld({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function Auswahl({ id, wert, setze, werte }: {
  id: string; wert: string; setze: (v: string) => void; werte: string[];
}) {
  const { t } = useSprache();
  const beschriftung: Record<string, string> = t.auswahl;
  return (
    <Select value={wert} onValueChange={setze}>
      <SelectTrigger id={id}><SelectValue placeholder={t.bitteWaehlen} /></SelectTrigger>
      <SelectContent>
        {werte.map((w) => (
          <SelectItem key={w} value={w}>{beschriftung[w] ?? w}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
