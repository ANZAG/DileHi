import { useEffect, useMemo, useRef, useState } from "react";
import { Download, FilePlus2, FolderOpen } from "lucide-react";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import Aufklapper from "@/neu/components/anmeldung/Aufklapper";
import WeitereZelte from "@/neu/components/zelte/WeitereZelte";
import EvalAreaCalculator from "@/neu/components/evaluation/EvalAreaCalculator";
import Platzbildwahl from "@/components/evaluation/Platzbildwahl";
import { LEERER_PLAN, hatInhalt, liesPlan, merkePlan, mitZelt, ohneZelt, type FreierPlan } from "@/components/evaluation/freierPlan";
import { sammleZelte } from "@/components/evaluation/lagerzelte";
import { alsPlandatei, ausPlandatei } from "@/components/evaluation/plandatei";
import { ablageAufDemGeraet, bildVomGeraet, merkeBild } from "@/components/evaluation/platzbild";
import { standardaufbau } from "@/components/evaluation/standardplaetze";
import { Feld } from "@/components/ui/feld";
import { Input } from "@/components/ui/input";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { useVereinszelte, type Vereinszelt } from "@/daten/vereinszelte";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { sichererName } from "@/lib/dateiname";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { speichereAls } from "@/lib/herunterladen";
import { SEITE } from "@/lib/layout";

const KEINE: Vereinszelt[] = [];

type Ersatz = ReturnType<typeof ausPlandatei>;

/**
 * Lagerplan ohne Veranstaltung: Zelte von Hand eintragen, verschieben, Fläche
 * ablesen und drucken, auf Wunsch über einem Bild vom Platz – auch für Lager, die nicht die des Vereins sind.
 */
export default function Zeltplaner() {
  const [plan, setPlan] = useState(liesPlan);
  const { toast } = useToast();
  const { hasPermission } = useAuth();
  const dateiwahl = useRef<HTMLInputElement>(null);
  /** Was den jetzigen Plan ersetzen soll: ein leerer oder der aus einer Datei. */
  const [ersatz, setErsatz] = useState<Ersatz | null>(null);
  // Der Lagerplan merkt sich Verschobenes selbst; ein neuer Plan braucht ihn frisch.
  const [ausgabe, setAusgabe] = useState(0);
  const aendere = (teil: Partial<FreierPlan>) => setPlan((alt) => ({ ...alt, ...teil }));
  useEffect(() => merkePlan(plan), [plan]);

  const { data: vereinszelte = KEINE } = useVereinszelte();
  const standard = useMemo(() => standardaufbau(vereinszelte), [vereinszelte]);
  const { zelte } = useMemo(
    () => sammleZelte({ responses: [], profilzelte: [], poolIds: [], vereinszelte, vereinszeltIds: plan.club_tents, eigene: plan.zelte }),
    [vereinszelte, plan.club_tents, plan.zelte]
  );

  const melde = (title: string, err: unknown) => toast({ title, description: fehlermeldung(err), variant: "destructive" });

  const ersetze = async ({ plan: neu, bild }: Ersatz) => {
    setErsatz(null);
    try {
      const map_image_path = bild && (await merkeBild(bild));
      if (plan.map_image_path) await ablageAufDemGeraet.entferne(plan.map_image_path);
      setPlan({ ...neu, map_image_path });
      setAusgabe((alt) => alt + 1);
    } catch (err) {
      melde("Der Plan ließ sich nicht laden", err);
    }
  };

  const speichere = async () => {
    try {
      const bild = plan.map_image_path ? await bildVomGeraet(plan.map_image_path) : null;
      speichereAls(await alsPlandatei(plan, bild ?? null), `${sichererName(`Zeltplan_${plan.titel}`)}.json`);
    } catch (err) {
      melde("Der Plan ließ sich nicht speichern", err);
    }
  };

  const oeffne = async (datei?: File) => {
    if (dateiwahl.current) dateiwahl.current.value = "";
    if (!datei) return;
    try {
      const geladen = ausPlandatei(await datei.text());
      if (hatInhalt(plan)) setErsatz(geladen);
      else await ersetze(geladen);
    } catch (err) {
      melde("Der Plan ließ sich nicht laden", err);
    }
  };

  const waehleDatei = () => dateiwahl.current?.click();

  const gefuellt = hatInhalt(plan);
  return (
    <div className={SEITE}>
      <Seitenkopf
        krumen={[{ label: "Veranstaltungen", to: "/intern/veranstaltungen" }]}
        titel="Zeltplaner"
        untertitel="Für jedes Lager, auch ohne Veranstaltung. Dein Plan bleibt auf diesem Gerät. Zum Aufheben oder Weitergeben speicherst du ihn als Datei."
        weitere={[
          ...(gefuellt ? [{ label: "Plan speichern", icon: Download, onSelect: speichere }] : []),
          { label: "Plan laden", icon: FolderOpen, onSelect: waehleDatei },
          ...(gefuellt ? [{ label: "Neuer Plan", icon: FilePlus2, onSelect: () => setErsatz({ plan: LEERER_PLAN, bild: null }) }] : []),
        ]}
      />
      <input ref={dateiwahl} type="file" accept=".json,application/json" className="hidden" aria-label="Zeltplan laden" onChange={(e) => oeffne(e.target.files?.[0])} />
      {ersatz && (
        <Rueckfrage
          className="planersatz"
          gefaehrlich={false}
          frage={hatInhalt(ersatz.plan) || ersatz.bild ? `${ersatz.plan.titel ? `„${ersatz.plan.titel}“` : "Den Plan aus der Datei"} laden?` : "Neuen Plan beginnen?"}
          hinweis="Der jetzige Plan wird dabei ersetzt. Willst du ihn behalten, speichere ihn vorher."
          bestaetigen={hatInhalt(ersatz.plan) || ersatz.bild ? "Laden" : "Neu beginnen"}
          onBestaetigen={() => ersetze(ersatz)}
          onAbbrechen={() => setErsatz(null)}
        />
      )}
      <div className="planname">
        <Feld label="Wofür ist der Plan? (optional)">
          <Input value={plan.titel} placeholder="z. B. Lager im Juni" onChange={(e) => aendere({ titel: e.target.value })} />
        </Feld>
      </div>
      <EvalAreaCalculator
        key={ausgabe}
        spacing={plan.spacing_m} setSpacing={(spacing_m: number) => aendere({ spacing_m })} saveSettings={aendere}
        selectedClubTents={plan.club_tents} zeltePflegbar={hasPermission("events.moderate")}
        zelte={zelte} standard={standard} ohneGroesse={[]} standorte={plan.tent_positions} wiese={plan.wiese} aenderbar
        eventTitle={plan.titel || undefined}
        bildadresse={ablageAufDemGeraet.adresse} mapImagePath={plan.map_image_path} mapScale={plan.map_scale}
      >
        <WeitereZelte
          titel="Zelte" zelte={plan.zelte}
          onEintragen={(zelt) => aendere({ zelte: mitZelt(plan.zelte, zelt) })}
          onHerausnehmen={(id) => aendere({ zelte: ohneZelt(plan.zelte, id) })}
        />
      </EvalAreaCalculator>
      <Aufklapper titel="Bild vom Platz" inhalt={plan.map_image_path ? "Liegt hinter dem Plan" : "Luftbild oder Skizze hinter den Plan legen"}>
        <Platzbildwahl ohneRahmen ablage={ablageAufDemGeraet} mapImagePath={plan.map_image_path} mapScale={plan.map_scale} onChange={aendere} />
      </Aufklapper>
    </div>
  );
}
