import { useState, type ReactElement } from "react";
import { Share2 } from "lucide-react";
import KopierKnopf from "@/components/KopierKnopf";
import LinkWithQr from "@/components/evaluation/LinkWithQr";
import { Button } from "@/components/ui/button";
import { Auswahl, type Wahl } from "@/components/ui/auswahl";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import type { Freigabelink } from "@/daten/bibliothekFreigabe";
import { useDarstellungen } from "@/hooks/useBibliothek";
import { useFreigabelinkBeenden, useFreigabelinkErstellen, useFreigabelinks } from "@/hooks/useBibliothekFreigabe";
import { datumDe, heuteIso } from "@/lib/datum";
import { FRISTEN, ablaufTag, endeDesTages, istAbgelaufen, type Frist } from "@/lib/freigabefrist";

const GANZ = "__ganz__";

const FRIST_WAHL: Wahl[] = (Object.keys(FRISTEN) as Frist[]).map((wert) => ({ wert, label: FRISTEN[wert] }));

const ALLE_BILDER = "alle";
const FREIE_BILDER = "freie";

const BILDER_WAHL: Wahl[] = [
  { wert: ALLE_BILDER, label: "Alle Bilder" },
  { wert: FREIE_BILDER, label: "Nur freie Bilder" },
];

const adresse = (link: Freigabelink) => `${window.location.origin}/freigabe/${link.token}`;

const gueltigkeit = (link: Freigabelink) =>
  !link.expires_at ? "gilt, bis du ihn beendest"
  : istAbgelaufen(link.expires_at) ? `abgelaufen am ${datumDe(link.expires_at)}`
  : `gilt bis ${datumDe(link.expires_at)}`;

/**
 * Knopf und Fenster zum Teilen der Bibliothek mit Leuten ohne Konto.
 *
 * @param darstellung Die Darstellung, auf deren Seite der Knopf steht; sie ist vorausgewählt.
 * @param ausloeser   Eigener Knopf, der das Fenster öffnet; ohne Angabe ein umrandeter mit Wort.
 */
export function TeilenKnopf({ darstellung, ausloeser }: { darstellung?: string; ausloeser?: ReactElement }) {
  const [offen, setOffen] = useState(false);
  return (
    <Dialog open={offen} onOpenChange={setOffen}>
      <DialogTrigger asChild>
        {ausloeser ?? <Button size="sm" variant="outline"><Share2 size={15} className="mr-1" aria-hidden /> Teilen</Button>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Wissensbibliothek teilen</DialogTitle>
          <DialogDescription>
            Wer den Link hat, liest ohne Konto mit, kann aber nichts ändern. Die Quellensammlung bleibt beim Verein.
          </DialogDescription>
        </DialogHeader>
        <NeuerLink darstellung={darstellung} />
        <VergebeneLinks offen={offen} />
      </DialogContent>
    </Dialog>
  );
}

function NeuerLink({ darstellung }: { darstellung?: string }) {
  const { data: darstellungen = [] } = useDarstellungen();
  const [umfang, setUmfang] = useState(darstellung ?? GANZ);
  const [frist, setFrist] = useState<Frist>("4-wochen");
  const [tag, setTag] = useState("");
  const [bilder, setBilder] = useState(ALLE_BILDER);
  const [fuer, setFuer] = useState("");
  const erstellen = useFreigabelinkErstellen();
  const link = erstellen.data;

  if (link) {
    return (
      <div className="space-y-3">
        <LinkWithQr
          label={link.label ? `Link für ${link.label}` : "Dein Link"}
          value={adresse(link)}
          hint={`Der Link ${gueltigkeit(link)}.`}
          readOnly
        />
        <Button size="sm" variant="outline" onClick={() => { erstellen.reset(); setFuer(""); }}>Weiteren Link erstellen</Button>
      </div>
    );
  }

  const bis = frist === "datum" ? tag : ablaufTag(frist);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        erstellen.mutate({
          label: fuer.trim() || null,
          presentation_id: umfang === GANZ ? null : umfang,
          expires_at: bis ? endeDesTages(bis) : null,
          free_images_only: bilder === FREIE_BILDER,
        });
      }}
    >
      <div>
        <Feld label="Was teilst du?">
          <Auswahl
            wert={umfang}
            onWechsel={setUmfang}
            optionen={[{ wert: GANZ, label: "Die ganze Bibliothek" }, ...darstellungen.map((d) => ({ wert: d.id, label: `Nur: ${d.title}` }))]}
            className="mt-1 h-10"
          />
        </Feld>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Feld label="Wie lange?">
            <Auswahl wert={frist} onWechsel={(w) => setFrist(w as Frist)} optionen={FRIST_WAHL} className="mt-1 h-10" />
          </Feld>
        </div>
        {frist === "datum" ? (
          <div>
            <Feld label="Letzter Tag">
              <Input type="date" required min={heuteIso()} value={tag} onChange={(e) => setTag(e.target.value)} className="mt-1" />
            </Feld>
          </div>
        ) : bis && (
          <p className="self-end text-sm text-muted-foreground sm:pb-2.5">bis {datumDe(bis)}</p>
        )}
      </div>
      <div>
        <Feld label="Welche Bilder?">
          <Auswahl wert={bilder} onWechsel={setBilder} optionen={BILDER_WAHL} className="mt-1 h-10" />
        </Feld>
        {bilder === FREIE_BILDER && (
          <p className="mt-1.5 text-sm text-muted-foreground">
            Bilder mit dem Rechtsstatus „intern“ oder „offen“ sehen Gäste dann nicht, auch keine Buchseiten daraus.
          </p>
        )}
      </div>
      <div>
        <Feld label="Für wen? (freiwillig, nur für euch)">
          <Input value={fuer} onChange={(e) => setFuer(e.target.value)} maxLength={120} placeholder="z. B. Interessierte vom Sommerlager" className="mt-1" />
        </Feld>
      </div>
      <Button type="submit" disabled={erstellen.isPending}>Link erstellen</Button>
    </form>
  );
}

function VergebeneLinks({ offen }: { offen: boolean }) {
  const { data: links = [] } = useFreigabelinks(offen);
  if (!links.length) return null;
  return (
    <section className="border-t pt-4">
      <h3 className="mb-1 text-sm font-semibold">Vergebene Links</h3>
      <ul className="divide-y">
        {links.map((l) => <LinkZeile key={l.id} link={l} />)}
      </ul>
    </section>
  );
}

function LinkZeile({ link }: { link: Freigabelink }) {
  const { data: darstellungen = [] } = useDarstellungen();
  const [fragt, setFragt] = useState(false);
  const beenden = useFreigabelinkBeenden();
  const umfang = link.presentation_id
    ? darstellungen.find((d) => d.id === link.presentation_id)?.title ?? link.presentation_id
    : "Die ganze Bibliothek";
  const name = link.label ?? umfang;
  const abgelaufen = !!link.expires_at && istAbgelaufen(link.expires_at);

  if (fragt) {
    return (
      <li className="py-3">
        <Rueckfrage
          frage={`Link „${name}“ beenden?`}
          hinweis="Wer ihn hat, kann ab sofort nicht mehr lesen."
          bestaetigen="Ja, beenden"
          beschaeftigt={beenden.isPending}
          onBestaetigen={() => beenden.mutate(link.id)}
          onAbbrechen={() => setFragt(false)}
        />
      </li>
    );
  }
  return (
    <li className="flex items-center gap-2 py-2.5">
      <div className="min-w-0 flex-1 text-sm">
        <p className={`break-words ${abgelaufen ? "text-muted-foreground" : ""}`}>{name}</p>
        <p className="text-xs text-muted-foreground">
          {[
            link.label && umfang,
            link.free_images_only && "nur freie Bilder",
            gueltigkeit(link),
            link.last_opened_at ? `zuletzt geöffnet am ${datumDe(link.last_opened_at)}` : "noch nicht geöffnet",
          ].filter(Boolean).join(" · ")}
        </p>
      </div>
      {!abgelaufen && <KopierKnopf text={adresse(link)} label={`Link „${name}“ kopieren`} className="h-9 w-9 shrink-0" />}
      <Button size="sm" variant="ghost" className="shrink-0" onClick={() => setFragt(true)}>
        {abgelaufen ? "Entfernen" : "Beenden"}
      </Button>
    </li>
  );
}
