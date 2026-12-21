import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Globe, FileText, ExternalLink, Settings2, Undo2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ladeSeoOrganisation, websiteSchluessel } from "@/daten/website";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { useWoerter } from "@/hooks/useBranding";
import { useToast } from "@/hooks/use-toast";
import { Hilfe } from "@/components/Hilfe";
import {
  legeSeiteAn, loescheSeite, ladeSeiten, slugify, aendereSeitenangaben, type SitePage,
  ladeGeloeschteSeiten, holeSeiteZurueck,
} from "@/daten/seiten";
import { ladeSprachstaende, sprachSchluessel } from "@/daten/sprachen";
import SprachfassungenZeile from "./SprachfassungenZeile";
import RahmentexteAdmin from "./RahmentexteAdmin";
import { Feld } from "@/components/ui/feld";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";

/**
 * Übersicht der selbst gebauten Seiten.
 *
 * Hier stehen nur die Seiten, die im Editor entstanden sind; Seiten, die als
 * Code im Projekt liegen, nicht.
 */
export default function SitePagesAdmin() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [anlegen, setAnlegen] = useState(false);
  const [titel, setTitel] = useState("");
  const [adresse, setAdresse] = useState("");
  const [einstellungen, setEinstellungen] = useState<SitePage | null>(null);
  const [loeschen, setLoeschen] = useState<string | null>(null);

  const darfLayout = hasPermission("site.layout_edit");

  const { data: seiten = [], isLoading } = useQuery({
    queryKey: websiteSchluessel.seiten(),
    queryFn: ladeSeiten,
  });

  // Der Stand der Sprachfassungen (en, fr) je Seite – siehe SprachfassungenZeile.
  const { data: sprachstaende = [] } = useQuery({
    queryKey: sprachSchluessel.staende(),
    queryFn: ladeSprachstaende,
    // Fehlt die Tabelle noch (Migration nicht eingespielt), bleibt die Liste
    // ohne Stände – nach einem Versuch, nicht nach vieren.
    retry: false,
  });

  const frisch = () => queryClient.invalidateQueries({ queryKey: websiteSchluessel.seiten() });

  const neu = useMutation({
    mutationFn: () => legeSeiteAn({ title: titel.trim(), slug: adresse.trim() || slugify(titel) }),
    onSuccess: () => {
      setAnlegen(false);
      setTitel("");
      setAdresse("");
      frisch();
    },
    onError: (err: Error) =>
      toast({ title: "Seite nicht angelegt", description: err.message, variant: "destructive" }),
  });

  const { wegklappen, istWeg } = useWegklappen();
  const entfernen = useMutation({
    mutationFn: (id: string) => loescheSeite(id),
    onSuccess: (_, id) => wegklappen(id, () => {
      frisch();
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.geloeschteSeiten() });
    }),
    onError: (err: Error) =>
      toast({ title: "Nicht gelöscht", description: err.message, variant: "destructive" }),
  });

  const meta = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof aendereSeitenangaben>[1] }) =>
      aendereSeitenangaben(id, patch),
    onSuccess: () => { setEinstellungen(null); frisch(); },
    onError: (err: Error) =>
      toast({ title: "Nicht gespeichert", description: err.message, variant: "destructive" }),
  });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-serif text-lg font-semibold">Seiten</h2><p className="text-sm text-muted-foreground max-w-prose">Neue Seiten bleiben Entwürfe, bis du sie im Editor veröffentlichst. Damit Besucher sie finden, trag sie danach unter „Menü“ ein.</p>
        </div>
        {darfLayout && !anlegen && (
          <Button data-tour="knopf-seite-anlegen" size="sm" onClick={() => setAnlegen(true)}>
            <Plus size={15} className="mr-1" /> Seite anlegen
          </Button>
        )}
      </div>

      {anlegen && (
        <div className="rounded-lg border bg-card p-4 mb-4 space-y-3">
          <div>
            <Label htmlFor="seite-titel" className="text-sm">Titel</Label>
            <Input
              id="seite-titel"
              value={titel}
              autoFocus
              onChange={(e) => {
                setTitel(e.target.value);
                // Die Adresse folgt dem Titel, solange niemand sie von Hand
                // angefasst hat. Wer sie ändert, behält seine Fassung.
                if (!adresse || adresse === slugify(titel)) setAdresse(slugify(e.target.value));
              }}
              placeholder="z. B. Ernährung im 13. Jahrhundert"
            />
          </div>
          <div>
            <Label htmlFor="seite-adresse" className="text-sm">Adresse</Label>
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted-foreground">/</span>
              <Input
                id="seite-adresse"
                value={adresse}
                onChange={(e) => setAdresse(slugify(e.target.value))}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Unter dieser Adresse ist die Seite zu finden. Überleg sie dir gut: Wird sie später geändert, funktionieren alte Links nicht mehr.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAnlegen(false)}>Abbrechen</Button>
            <Button disabled={!titel.trim() || neu.isPending} onClick={() => neu.mutate()}>
              {neu.isPending ? "Wird angelegt …" : "Anlegen und bearbeiten"}
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Lade Seiten …</p>
      ) : seiten.length === 0 ? (
        <div className="py-12 text-center border rounded-lg bg-card">
          <FileText className="mx-auto mb-3 text-muted-foreground" size={28} />
          <p className="text-sm text-muted-foreground">
            Noch keine eigene Seite. Leg mit „Seite anlegen“ die erste an – Impressum und Datenschutzerklärung braucht jede Website.
          </p>
        </div>
      ) : (
        <ul className="divide-y rounded-lg border bg-card overflow-hidden">
          {seiten.map((s: SitePage, i: number) => (
            <Wegklappen key={s.id} als="li" weg={istWeg(s.id)}>
              <div>
                <div className="flex flex-wrap items-center gap-2 p-3">
                <span className="min-w-0 flex-1 basis-full sm:basis-auto">
                  <span className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-sm break-words">{s.title}</span>
                    {s.is_published ? (
                      // Ohne `role` liest die Vorlesesoftware das Schild nicht vor.
                      <Globe size={13} role="img" className="text-primary shrink-0" aria-label="Veröffentlicht" />
                    ) : (
                      <span className="text-xs px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                        Entwurf
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground break-all">/{s.slug}</span>
                  <SprachfassungenZeile seitenId={s.id} staende={sprachstaende} />
                </span>

                {s.is_published && (
                  <Button variant="ghost" size="icon" asChild title="Ansehen">
                    <a
                      href={`/${s.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`„${s.title}“ ansehen (neues Fenster)`}
                    >
                      <ExternalLink size={15} />
                    </a>
                  </Button>
                )}

                {darfLayout && (
                  <Button
                    variant="ghost" size="icon"
                    data-tour={i === 0 ? "seite-einstellungen" : undefined}
                    aria-label={`Einstellungen von „${s.title}“`}
                    title="Adresse, Beschreibung, Sichtbarkeit"
                    onClick={() => setEinstellungen(einstellungen?.id === s.id ? null : s)}
                  >
                    <Settings2 size={15} />
                  </Button>
                )}

                <Button variant="outline" size="sm" asChild data-tour={i === 0 ? "seite-bearbeiten" : undefined}>
                  <Link to={`/intern/seiten/${s.id}`}>
                    <Pencil size={14} className="mr-1" /> Bearbeiten
                  </Link>
                </Button>

                {/* Der Platz bleibt stehen, damit die Zeilen fluchten. */}
                <span className="w-10 shrink-0 flex justify-center">
                  {darfLayout && !s.is_system && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Seite „${s.title}“ löschen`}
                      aria-expanded={loeschen === s.id}
                      onClick={() => setLoeschen(loeschen === s.id ? null : s.id)}
                    >
                      <Trash2 size={15} className="text-destructive" />
                    </Button>
                  )}
                  </span>
                </div>

                {loeschen === s.id && (
                  <Rueckfrage
                    className="border-t px-3 py-3"
                    frage={`Seite „${s.title}“ löschen?`}
                    hinweis="Sie verschwindet sofort von der Website, Menüpunkt und Übersetzungen gehen verloren. Den Inhalt kannst du unter „Gelöschte Seiten“ als Entwurf zurückholen."
                    beschaeftigt={entfernen.isPending}
                    onBestaetigen={() => { entfernen.mutate(s.id); setLoeschen(null); }}
                    onAbbrechen={() => setLoeschen(null)}
                  />
                )}

                {einstellungen?.id === s.id && (
                  <SeitenEinstellungen
                    seite={s}
                    pending={meta.isPending}
                    onAbbrechen={() => setEinstellungen(null)}
                    onSpeichern={(patch) => meta.mutate({ id: s.id, patch })}
                  />
                )}
              </div>
            </Wegklappen>
          ))}
        </ul>
      )}

      {darfLayout && <GeloeschteSeiten />}

      {darfLayout && <RahmentexteAdmin />}
    </div>
  );
}

/**
 * Gelöschte Seiten, die sich als Entwurf zurückholen lassen. Bleibt
 * unsichtbar, solange nichts gelöscht ist.
 */
function GeloeschteSeiten() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [offen, setOffen] = useState(false);

  const { data: geloescht = [] } = useQuery({
    queryKey: websiteSchluessel.geloeschteSeiten(),
    queryFn: ladeGeloeschteSeiten,
    // Ohne die Migration fehlt die Tabelle; dann bleibt der Bereich einfach weg.
    retry: false,
  });

  const zurueck = useMutation({
    mutationFn: (fassungId: string) => holeSeiteZurueck(fassungId),
    onSuccess: (_, fassungId) => {
      const titel = geloescht.find((g) => g.id === fassungId)?.title ?? "Die Seite";
      toast({ variant: "erfolg", title: `„${titel}“ ist als Entwurf zurück` });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.geloeschteSeiten() });
      queryClient.invalidateQueries({ queryKey: websiteSchluessel.seiten() });
    },
    onError: (err: Error) =>
      toast({ title: "Nicht zurückgeholt", description: err.message, variant: "destructive" }),
  });

  if (geloescht.length === 0) return null;

  return (
    <div className="mt-3">
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        aria-expanded={offen}
        onClick={() => setOffen(!offen)}
      >
        Gelöschte Seiten ({geloescht.length})
      </Button>
      {offen && (
        <ul className="mt-1 divide-y rounded-lg border bg-card">
          {geloescht.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-2 p-3">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium break-words">{g.title}</span>
                <span className="block text-xs text-muted-foreground">
                  /{g.slug} · gelöscht am {format(parseISO(g.created_at), "dd.MM.yyyy")}
                </span>
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={zurueck.isPending}
                onClick={() => zurueck.mutate(g.id)}
              >
                <Undo2 size={14} className="mr-1" /> Zurückholen
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Warnt, wenn „Der Verein selbst“ schon woanders steht.
 *
 * Mehrere Seiten, die den Verein als eigenstaendige Organisation ausweisen,
 * geben Suchmaschinen konkurrierende Kandidaten fuer dieselbe Frage. Nur ein
 * Hinweis, kein Verbot.
 */
function OrganisationHinweis({ eigeneId, gewaehlt }: { eigeneId: string; gewaehlt: string }) {
  const { data: seiten = [] } = useQuery({
    queryKey: websiteSchluessel.seoOrganisation(),
    queryFn: ladeSeoOrganisation,
    enabled: gewaehlt === "organisation",
  });

  if (gewaehlt !== "organisation") return null;
  const andere = seiten.filter((s) => s.id !== eigeneId);
  if (andere.length === 0) return null;

  return (
    <p className="text-xs text-zustand-warnung mt-1">
      Steht bereits auf {andere.map((s) => `„${s.title}“`).join(", ")}. Für
      euch selbst sollte es genau eine Seite geben, meist die Startseite.
      Für die übrigen passt „Eine Seite über uns“.
    </p>
  );
}

/**
 * Adresse, Beschreibung und Sichtbarkeit einer Seite.
 *
 * Die Adresse ist der Link (`epochen/mittelalter` → /epochen/mittelalter);
 * Schrägstriche gliedern nur, eine zweite Ebene gibt es nicht. Ändert man sie,
 * laufen alte Links ins Leere – deshalb der Hinweis, und deshalb steht das
 * nicht direkt in der Liste.
 */
function SeitenEinstellungen({ seite, pending, onAbbrechen, onSpeichern }: {
  seite: SitePage;
  pending: boolean;
  onAbbrechen: () => void;
  onSpeichern: (patch: Parameters<typeof aendereSeitenangaben>[1]) => void;
}) {
  const woerter = useWoerter();
  const [titel, setTitel] = useState(seite.title);
  const [adresse, setAdresse] = useState(seite.slug);
  const [beschreibung, setBeschreibung] = useState(seite.seo_description ?? "");
  const [versteckt, setVersteckt] = useState(seite.noindex);
  const [suchtitel, setSuchtitel] = useState(seite.seo_title ?? "");
  const [datenart, setDatenart] = useState(seite.seo_type ?? "keine");

  const adresseGeaendert = adresse !== seite.slug;

  return (
    <div className="border-t bg-muted/20 p-4 space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <Feld label="Titel" labelClassName="text-sm">
            <Input value={titel} onChange={(e) => setTitel(e.target.value)} />
          </Feld>
        </div>
        <div>
          <Label htmlFor="seitenadresse" className="text-sm">Adresse</Label>
          <div className="flex items-center gap-1">
            <span className="text-sm text-muted-foreground">/</span>
            <Input id="seitenadresse" value={adresse} onChange={(e) => setAdresse(slugify(e.target.value))} />
          </div>
          {adresseGeaendert && (
            <p className="text-xs text-zustand-warnung mt-1">
              Wer die alte Adresse /{seite.slug} aufruft, landet danach im Leeren. Menüpunkte ziehen mit, Links auf anderen Websites, in Mails oder Lesezeichen nicht.
            </p>
          )}
        </div>
      </div>

      <div>
        <Feld label="Titel in der Trefferliste" labelClassName="text-sm">
          <Input
            value={suchtitel}
            onChange={(e) => setSuchtitel(e.target.value)}
            placeholder={`${titel} | Kurzname`}
          />
        </Feld>
        <p className="text-xs text-muted-foreground mt-1">
          Meist reicht es, das Feld leer zu lassen. Für wichtige Seiten lohnt ein eigener Titel: Er ist das Erste, was man in der Trefferliste von euch liest.
        </p>
      </div>

      <div>
        <Feld label="Angaben für Suchmaschinen" labelClassName="text-sm">
          <Select value={datenart} onValueChange={setDatenart}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="keine">Keine besonderen</SelectItem>
              <SelectItem value="organisation">{woerter.organisationBestimmt} selbst (nur eine Seite)</SelectItem>
              <SelectItem value="ueber_uns">Eine Seite über uns</SelectItem>
              <SelectItem value="angebot">Was wir anbieten</SelectItem>
              <SelectItem value="artikel">Ein Thema oder Beitrag</SelectItem>
            </SelectContent>
          </Select>
        </Feld>
        <p className="text-xs text-muted-foreground mt-1">
          Hilft Suchmaschinen einzuordnen, worum es auf der Seite geht. Im Zweifel „Keine besonderen“ lassen; Name, Anschrift und Web-Adresse kommen aus euren Angaben im Erscheinungsbild.
        </p>
        <OrganisationHinweis eigeneId={seite.id} gewaehlt={datenart} />
      </div>

      <div>
        <Feld label="Beschreibung für Suchmaschinen" labelClassName="text-sm">
          <Input
            value={beschreibung}
            onChange={(e) => setBeschreibung(e.target.value)}
            placeholder="Ein bis zwei Sätze, die in der Trefferliste stehen."
          />
        </Feld>
      </div>

      <label className="flex items-center gap-2 cursor-pointer text-sm">
        <input
          type="checkbox"
          checked={versteckt}
          onChange={(e) => setVersteckt(e.target.checked)}
          className="h-4 w-4"
        />
        Nicht in Suchmaschinen aufnehmen
      </label>
      <Hilfe k="seite_versteckt" />

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onAbbrechen}>Abbrechen</Button>
        <Button
          disabled={!titel.trim() || !adresse.trim() || pending}
          onClick={() => onSpeichern({
            seo_title: suchtitel.trim() || null,
            seo_type: datenart,
            title: titel.trim(),
            slug: adresse.trim(),
            seo_description: beschreibung.trim() || null,
            noindex: versteckt,
          })}
        >
          Speichern
        </Button>
      </div>
    </div>
  );
}
