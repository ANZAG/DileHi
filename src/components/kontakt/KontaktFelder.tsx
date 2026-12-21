import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Haken } from "@/components/ui/haken";
import Datenschutzhinweis from "@/components/kontakt/Datenschutzhinweis";
import { supabase } from "@/integrations/supabase/client";
import { sendeKontaktnachricht } from "@/daten/website";
import { useToast } from "@/hooks/use-toast";
import { useSprache } from "@/hooks/useSprache";
import { mitWerten } from "@/lib/texte";

/**
 * Der Editor kommt erst, wenn das Formular in Sicht kommt: Er ist der grösste
 * Teil des Formulars (rund 150 KB gepackt), und das Formular steht als
 * Baustein auch ganz unten auf der Startseite. Bis er da ist, steht ein gleich
 * hoher Rahmen an seiner Stelle.
 */
const ForumEditor = lazy(() => import("@/components/forum/ForumEditor"));

/** Platzhalter in der Grösse des Editors (Leiste plus min-h-[8rem]). */
function EditorPlatzhalter({ aufwecken }: { aufwecken?: () => void }) {
  const { t } = useSprache();
  return (
    <div
      className="rounded-md border border-input bg-background min-h-[10.75rem] px-3 py-2.5 text-sm text-muted-foreground"
      onPointerDown={aufwecken}
      onFocus={aufwecken}
      tabIndex={aufwecken ? 0 : -1}
      aria-label={t.nachricht}
    >
      {t.deineNachricht}
    </div>
  );
}

/** Wird true, sobald das Element in die Nähe des sichtbaren Bereichs kommt. */
function useInSicht<T extends Element>(): [React.RefObject<T>, boolean, () => void] {
  const ref = useRef<T>(null);
  const [inSicht, setInSicht] = useState(false);
  useEffect(() => {
    if (inSicht || !ref.current) return;
    if (typeof IntersectionObserver === "undefined") { setInSicht(true); return; }
    const beobachter = new IntersectionObserver(
      (eintraege) => { if (eintraege.some((e) => e.isIntersecting)) setInSicht(true); },
      { rootMargin: "400px" },
    );
    beobachter.observe(ref.current);
    return () => beobachter.disconnect();
  }, [inSicht]);
  return [ref, inSicht, () => setInSicht(true)];
}

const generateCaptcha = () => {
  const a = Math.floor(Math.random() * 10) + 1;
  const b = Math.floor(Math.random() * 10) + 1;
  // Die Frage selbst entsteht erst beim Anzeigen – in der Sprache der Seite.
  return { a, b, answer: a + b };
};

const EINGABE =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm " +
  "ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/**
 * Das Kontaktformular – auf der Kontaktseite und als Baustein im Seiteneditor.
 *
 * Die Nachricht ist formatierbar (fett, kursiv, Aufzählung, Link): Mit Absätzen
 * und Aufzählungen bleibt eine Anfrage in der Verwaltung lesbar, als ein Block
 * Text kaum.
 */
export default function KontaktFelder({ kompakt = false }: { kompakt?: boolean }) {
  const { toast } = useToast();
  const { t } = useSprache();
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [honeypot, setHoneypot] = useState("");
  const [captchaInput, setCaptchaInput] = useState("");
  const [captcha, setCaptcha] = useState(generateCaptcha);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [editorOrt, editorLaden, editorJetzt] = useInSicht<HTMLDivElement>();
  const bestaetigung = useRef<HTMLHeadingElement>(null);

  // Nach dem Senden verschwindet der Knopf, auf dem der Fokus lag. Ohne das
  // hier stünde der Screenreader im Leeren und sagte nichts vom Erfolg.
  useEffect(() => {
    if (sent) bestaetigung.current?.focus();
  }, [sent]);

  const nachrichtLeer = form.message.replace(/<[^>]*>/g, "").trim() === "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (honeypot) return; // Falle für Bots

    if (parseInt(captchaInput) !== captcha.answer) {
      toast({ title: t.captchaFalsch, description: t.captchaHinweis, variant: "destructive" });
      setCaptcha(generateCaptcha());
      setCaptchaInput("");
      return;
    }

    if (!form.name.trim() || !form.email.trim() || nachrichtLeer) {
      toast({ title: t.alleFelder, variant: "destructive" });
      return;
    }

    setSending(true);
    const nachricht = form.message.trim();
    const error = await sendeKontaktnachricht({
      name: form.name.trim(),
      email: form.email.trim(),
      message: nachricht,
    }).then(() => null, (err: unknown) => err);

    // Mailbenachrichtigung ohne Warten: Die Nachricht steht bereits in der
    // Datenbank und ist in der Verwaltung sichtbar.
    supabase.functions.invoke("notify-contact", {
      body: { name: form.name.trim(), email: form.email.trim(), message: nachricht },
    }).catch(() => undefined);

    setSending(false);
    if (error) {
      toast({ title: t.fehler, description: t.nichtGesendet, variant: "destructive" });
    } else {
      setSent(true);
    }
  };

  if (sent) {
    return (
      <div className="text-center py-8 animate-in fade-in zoom-in-90 duration-300 motion-reduce:animate-none">
        <Haken kreis size={48} className="text-primary mx-auto mb-4" />
        <h2 ref={bestaetigung} tabIndex={-1} className="font-serif text-2xl font-bold mb-2 outline-none">{t.gesendetTitel}</h2>
        <p className="text-muted-foreground">
          {t.gesendetText}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={kompakt ? "space-y-4" : "p-6 rounded-lg border bg-card space-y-4"}>
      <p className="text-xs text-muted-foreground">{t.pflichtHinweis}</p>
      {/* Honigtopf – für Menschen unsichtbar, Bots füllen ihn aus. */}
      <input
        type="text"
        name="website"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        className="hidden"
        tabIndex={-1}
        autoComplete="off"
      />

      <div>
        <label htmlFor="contact-name" className="text-sm font-medium mb-1.5 block">{t.name} *</label>
        <input
          id="contact-name" type="text" required maxLength={100} autoComplete="name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={EINGABE}
          placeholder={t.deinName}
        />
      </div>

      <div>
        <label htmlFor="contact-email" className="text-sm font-medium mb-1.5 block">{t.email} *</label>
        <input
          id="contact-email" type="email" required maxLength={255} autoComplete="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className={EINGABE}
          placeholder={t.emailBeispiel}
        />
      </div>

      <div ref={editorOrt}>
        <span aria-hidden="true" className="text-sm font-medium mb-1.5 block">{t.nachricht} *</span>
        {editorLaden ? (
          <Suspense fallback={<EditorPlatzhalter />}>
            <ForumEditor
              value={form.message}
              onChange={(html) => setForm((f) => ({ ...f, message: html }))}
              placeholder={t.deineNachricht}
              beschriftung={t.nachricht}
              umfang="knapp"
            />
          </Suspense>
        ) : (
          <EditorPlatzhalter aufwecken={editorJetzt} />
        )}
      </div>

      <div>
        <label htmlFor="contact-captcha" className="text-sm font-medium mb-1.5 block">{mitWerten(t.rechenaufgabe, captcha)}</label>
        <input
          id="contact-captcha" type="number" required
          value={captchaInput}
          onChange={(e) => setCaptchaInput(e.target.value)}
          className={`${EINGABE} w-32`}
          placeholder="?"
        />
      </div>

      <button
        type="submit"
        disabled={sending}
        className="w-full h-10 rounded-md bg-primary text-primary-foreground font-medium text-sm
          hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center justify-center gap-2"
      >
        <Send size={16} />
        {sending ? t.wirdGesendet : t.nachrichtSenden}
      </button>
      <Datenschutzhinweis text={t.datenschutzKontakt} />
    </form>
  );
}
