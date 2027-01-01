import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Bell, Download, KeyRound, Minus, Plus, Shield, Tent, User, X, type LucideIcon } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { alsJson } from "@/lib/json";
import { datumDe } from "@/lib/datum";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import PushToggle from "@/components/PushToggle";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import { useOnboarding } from "@/components/onboarding/useOnboarding";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Feld } from "@/components/ui/feld";
import PersonaEditor from "@/neu/components/personas/PersonaEditor";
import MeineNachweise from "@/neu/components/nachweise/MeineNachweise";
import FormFieldRenderer from "@/neu/components/event-forms/FormFieldRenderer";
import { ClaudeVerbindung } from "@/components/konto/ClaudeVerbindung";
import { useProfilfelder, bereichAn, freieFelder } from "@/hooks/useProfilfelder";
import { useBeitragsmodell } from "@/hooks/useBeitragsmodell";
import { useBeitragsstufen } from "@/hooks/useBeitragsstufen";
import { useModule } from "@/hooks/useModule";
import { beitragseinzugZeigen, mitgliedsartZeigen } from "@/lib/profilabschnitte";
import { useWoerter } from "@/hooks/useBranding";
import { SEITE } from "@/lib/layout";
import { geocodeOrt } from "@/lib/geocode";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { PASSWORT_LAENGE } from "@/lib/passwort";
import { supabase } from "@/integrations/supabase/client";
import { useDateiOeffnen } from "@/hooks/useDateiOeffnen";
import { aendereProfil, ladeAntragsdateien, ladeProfil, ladeZelte, mitgliedSchluessel } from "@/daten/mitglieder";
import Zeile, { LeseZeile } from "@/neu/components/profil/Zeile";
import Zelte from "@/neu/components/profil/Zelte";
import Einwilligungen, { Notfallkontakt, useMeineEinwilligungen, useNotfallkontakte } from "@/neu/components/profil/Einwilligungen";

type Teil = "du" | "mitgliedschaft" | "ausruestung" | "nachrichten" | "zugang";
interface Fehlt { id: string; kurz: string; satz: string; teil: Teil }

const ESSEN = ["Keine Einschränkung", "Vegetarisch", "Vegan"];
const EINZUG = { jaehrlich: "Jährlich", halbjaehrlich: "Halbjährlich" };

function useSchmal() {
  const [schmal, setSchmal] = useState(() => matchMedia("(max-width:760px)").matches);
  useEffect(() => {
    const m = matchMedia("(max-width:760px)");
    // Wer das Handy mitten im Eintippen dreht, soll das Getippte behalten.
    const h = () => { if (!document.querySelector(".angabe-offen")) setSchmal(m.matches); };
    m.addEventListener("change", h);
    return () => m.removeEventListener("change", h);
  }, []);
  return schmal;
}

/** Eine Reihe von Auswahlknöpfen, von denen genau einer gilt. */
function Pillen({ label, wert, auswahl, onWahl }: { label: string; wert: string; auswahl: { key: string; label: string }[]; onWahl: (k: string) => void }) {
  return (
    <div>
      <p className="feldname">{label}</p>
      <div className="pillen" role="group" aria-label={label}>
        {auswahl.map((a) => <button key={a.key} type="button" aria-pressed={wert === a.key} onClick={() => onWahl(a.key)}>{a.label}</button>)}
      </div>
    </div>
  );
}

/** Antwort auf ein frei zusammengestelltes Profilfeld, zum Lesen. */
function alsText(wert: unknown): string {
  if (wert === true) return "Ja";
  if (wert === false) return "Nein";
  if (Array.isArray(wert)) return wert.join(", ");
  return wert == null ? "" : String(wert);
}

/**
 * Mein Profil: fünf Teile, am Laptop als Register, am Handy zum Aufklappen.
 * Jede Angabe ist eine Zeile und wird für sich gespeichert.
 */
const Profile = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const oeffneDatei = useDateiOeffnen();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const schmal = useSchmal();
  const woerter = useWoerter();
  const { data: p } = useQuery({ queryKey: mitgliedSchluessel.profil(user?.id), enabled: !!user, queryFn: () => ladeProfil(user!.id) });
  const { data: zelte = [] } = useQuery({ queryKey: mitgliedSchluessel.zelteVon(user?.id), enabled: !!user, queryFn: () => ladeZelte(user!.id) });
  const { data: antrag = [] } = useQuery({ queryKey: mitgliedSchluessel.antragsdateien(user?.id), enabled: !!user, queryFn: () => ladeAntragsdateien(user!.id) });
  const { data: profilfelder = [] } = useProfilfelder();
  const { data: module } = useModule();
  const { modell } = useBeitragsmodell();
  const stufen = useBeitragsstufen();
  const { aufgaben, bereit, ausblenden } = useOnboarding();
  const an = (bereich: string) => bereichAn(profilfelder, bereich, module);
  const { offen: einwilligungenOffen } = useMeineEinwilligungen(an("einwilligungen"));
  const kontakte = useNotfallkontakte(an("einwilligungen"));

  // Der offene Teil steht in der Adresse, damit andere Seiten direkt darauf verweisen können.
  const [params, setParams] = useSearchParams();
  const [zeile, setZeile] = useState<string | null>(null);
  const setTeil = useCallback((t: Teil | null) => { setZeile(null); setParams({ teil: t ?? "zu" }, { replace: true }); }, [setParams]);
  const gewaehlt = params.get("teil");

  // Die Einführung zeigt auf einzelne Stellen; ihr Teil muss dafür offen sein.
  useEffect(() => {
    const hoeren = (e: Event) => {
      const anker = (e as CustomEvent<{ anker?: string }>).detail?.anker;
      if (!anker?.startsWith("profil-")) return;
      setTeil(["profil-zelte", "profil-darstellung", "profil-nachweise"].includes(anker) ? "ausruestung"
        : ["profil-mitgliedschaft", "profil-einwilligungen"].includes(anker) ? "mitgliedschaft" : "du");
    };
    window.addEventListener("tour-anker", hoeren);
    return () => window.removeEventListener("tour-anker", hoeren);
  }, [setTeil]);

  if (!p || !user) return <div className={SEITE}><Seitenkopf titel="Mein Profil" tour="start" /></div>;

  const digest = (p as { notify_digest?: boolean }).notify_digest ?? true;
  const extra = ((p as { extra?: unknown }).extra ?? {}) as Record<string, unknown>;

  const speichere = async (aenderung: Parameters<typeof aendereProfil>[1]) => {
    await aendereProfil(user.id, aenderung);
    await queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.profil(user.id) });
  };
  const sofort = (aenderung: Parameters<typeof aendereProfil>[1]) => speichere(aenderung).catch((err) =>
    toast({ title: "Nicht gespeichert", description: fehlermeldung(err), variant: "destructive" }));

  /** Punkt auf der Karte zum Ort. Ist der Kartendienst nicht erreichbar, bleibt der alte Punkt. */
  const punkt = async (zip: string, city: string) => {
    if (!zip && !city) return {};
    const ort = await geocodeOrt(zip, city).catch(() => null);
    if (ort) return { map_lat: ort.lat, map_lng: ort.lng };
    toast({ title: "Der Ort steht noch nicht auf der Karte", description: "Bitte prüfe Postleitzahl und Ort.", variant: "destructive" });
    return {};
  };
  const setzeKarte = async (sichtbar: boolean) => {
    if (!sichtbar) return sofort({ show_on_map: false, map_lat: null, map_lng: null });
    return sofort({ show_on_map: true, ...(p.map_lat == null ? await punkt(p.zip ?? "", p.city ?? "") : {}) });
  };

  const z = { offen: zeile, setOffen: setZeile };
  const text = (label: string, wert: string, setze: (w: string) => void, x: Record<string, unknown> = {}) => (
    <div><Feld label={label}><Input value={wert} onChange={(e) => setze(e.target.value)} {...x} /></Feld></div>
  );
  const artZeigen = mitgliedsartZeigen(stufen.length);
  const artName = stufen.find((a) => a.key === p.membership_type)?.label;
  const voll = [p.first_name, p.last_name].filter(Boolean).join(" ");
  const ort = [p.zip, p.city].filter(Boolean).join(" ");
  const essen = [p.diet, p.allergies].filter(Boolean).join(", ");

  const du = (
    <>
      <div data-tour="profil-daten">
        <Zeile {...z} id="name" titel="Name" wert={[p.salutation, voll].filter(Boolean).join(" ")}
          stand={{ salutation: p.salutation ?? "", first_name: p.first_name ?? "", last_name: p.last_name ?? "" }}
          onSpeichern={(e) => speichere(e)}
          felder={(e, s) => <>
            <Pillen label="Anrede" wert={e.salutation} auswahl={[{ key: "", label: "Keine" }, { key: "Frau", label: "Frau" }, { key: "Herr", label: "Herr" }]} onWahl={(salutation) => s({ salutation })} />
            <div className="zwei">{text("Vorname", e.first_name, (first_name) => s({ first_name }), { autoComplete: "given-name" })}{text("Nachname", e.last_name, (last_name) => s({ last_name }), { autoComplete: "family-name" })}</div>
          </>} />
        <Zeile {...z} id="anzeige" titel="So sehen dich andere" wert={p.display_name} stand={{ display_name: p.display_name ?? "" }} onSpeichern={(e) => speichere(e)}
          felder={(e, s) => text("Anzeigename", e.display_name, (display_name) => s({ display_name }), { autoComplete: "nickname" })} />
        <Zeile {...z} id="telefon" titel="Telefon" wert={p.phone} stand={{ phone: p.phone ?? "" }} onSpeichern={(e) => speichere(e)}
          felder={(e, s) => text("Telefon oder Handy", e.phone, (phone) => s({ phone }), { type: "tel", autoComplete: "tel" })} />
        <Zeile {...z} id="anschrift" titel="Anschrift" wert={[p.street, ort].filter(Boolean).join(", ")}
          stand={{ street: p.street ?? "", zip: p.zip ?? "", city: p.city ?? "" }}
          onSpeichern={async (e) => {
            const umgezogen = e.zip !== (p.zip ?? "") || e.city !== (p.city ?? "");
            await speichere({ ...e, ...(p.show_on_map && umgezogen ? await punkt(e.zip, e.city) : {}) });
          }}
          felder={(e, s) => <>
            {text("Straße und Hausnummer", e.street, (street) => s({ street }), { autoComplete: "street-address" })}
            <div className="plz">{text("PLZ", e.zip, (zip) => s({ zip }), { autoComplete: "postal-code", inputMode: "numeric" })}{text("Ort", e.city, (city) => s({ city }), { autoComplete: "address-level2" })}</div>
          </>} />
        <Zeile {...z} id="geburtstag" titel="Geburtstag" wert={p.birthdate && datumDe(p.birthdate)} stand={{ birthdate: p.birthdate ?? "" }}
          onSpeichern={(e) => speichere({ birthdate: e.birthdate || null })}
          felder={(e, s) => text("Geburtstag", e.birthdate, (birthdate) => s({ birthdate }), { type: "date", autoComplete: "bday" })} />
        {an("ernaehrung") && (
          <Zeile {...z} id="essen" titel="Essen" hilfe="ernaehrung" wert={essen} stand={{ diet: p.diet ?? "", allergies: p.allergies ?? "" }}
            onSpeichern={(e) => speichere({ diet: e.diet || null, allergies: e.allergies || null })}
            felder={(e, s) => <>
              <Pillen label="Wie isst du?" wert={e.diet} auswahl={ESSEN.map((k) => ({ key: k, label: k }))} onWahl={(k) => s({ diet: e.diet === k ? "" : k })} />
              <div><Feld label="Allergien und Unverträglichkeiten"><Textarea rows={2} value={e.allergies} placeholder="z. B. Nüsse, Laktose" onChange={(x) => s({ allergies: x.target.value })} /></Feld></div>
            </>} />
        )}
        {freieFelder(profilfelder).filter((f) => f.type !== "section").map((f) => (
          <Zeile key={f.id} {...z} id={f.id} titel={f.label} wert={alsText(extra[f.id])} stand={{ wert: extra[f.id] }}
            onSpeichern={(e) => speichere({ extra: alsJson({ ...extra, [f.id]: e.wert }) })}
            felder={(e, s) => <FormFieldRenderer field={f} value={e.wert} onChange={(wert) => s({ wert })} />} />
        ))}
      </div>
      {an("einwilligungen") && <Notfallkontakt {...z} />}
      {an("karte") && (
        <label className="angabe schalten"><span>Mitgliederkarte</span>
          <b>{p.show_on_map ? "Dein Wohnort ist zu sehen" : "Du bist nicht zu sehen"}<small>Andere Mitglieder sehen Anzeigename und Ort, nie die Adresse.</small></b>
          <Switch checked={!!p.show_on_map} onCheckedChange={setzeKarte} aria-label="Meinen Wohnort auf der Mitgliederkarte zeigen" />
        </label>
      )}
      <label className="angabe schalten"><span>Farben</span>
        <b>{p.area_colors ? "Jeder Bereich in eigener Farbe" : "Überall der Goldton"}<small>Gilt nur für dich, auf allen deinen Geräten.</small></b>
        <Switch checked={p.area_colors} onCheckedChange={(area_colors) => sofort({ area_colors })} aria-label="Jeder Bereich in eigener Farbe" />
      </label>
    </>
  );

  const mitgliedschaft = (
    <>
      <div data-tour="profil-mitgliedschaft">
        {!p.is_active && <LeseZeile titel="Beendet" wert={p.exit_date ? datumDe(p.exit_date) : "Ja"} />}
        {p.entry_date && <LeseZeile titel="Dabei seit" wert={datumDe(p.entry_date)} zusatz="Eintrag durch die Verwaltung" />}
        {artZeigen && (
          <LeseZeile titel={woerter.mitgliedsart} wert={artName ?? "Noch nicht eingetragen"} zusatz={`Zum Wechseln kurz melden bei: ${woerter.leitung}`} />
        )}
        {beitragseinzugZeigen(module, modell) && (
          <Zeile {...z} id="einzug" titel="Beitrag zahlen" hilfe="beitragsintervall" wert={EINZUG[(p.contribution_interval as keyof typeof EINZUG) || "jaehrlich"]}
            stand={{ contribution_interval: p.contribution_interval || "jaehrlich" }} onSpeichern={(e) => speichere(e)}
            felder={(e, s) => <Pillen label="Wie oft?" wert={e.contribution_interval} auswahl={Object.entries(EINZUG).map(([key, label]) => ({ key, label }))} onWahl={(contribution_interval) => s({ contribution_interval })} />} />
        )}
        {an("antrag") && antrag.map((d) => (
          <button key={d.id} type="button" className="angabe" onClick={() => oeffneDatei("internal-files", d.storage_path)}><span>Mitgliedsantrag</span><b>{d.name}</b><Download size={18} aria-hidden /><span className="sr-only">herunterladen</span></button>
        ))}
      </div>
      {an("einwilligungen") && <Einwilligungen />}
    </>
  );

  const ausruestung = (an("zelte") || an("darstellung") || an("nachweise")) && (
    <>
      {an("zelte") && <Zelte />}
      {an("darstellung") && <PersonaEditor />}
      {an("nachweise") && <MeineNachweise />}
    </>
  );

  const nachrichten = (
    <>
      <label className="angabe schalten"><span>E-Mail am Abend</span>
        <b>{digest ? "Ein" : "Aus"}<small>Eine Mail am Tag, und nur wenn es Neues gibt.</small></b>
        <Switch checked={digest} onCheckedChange={(notify_digest) => sofort({ notify_digest } as Parameters<typeof aendereProfil>[1])} aria-label="Tägliche Zusammenfassung per E-Mail" />
      </label>
      <div className="geraet"><PushToggle /></div>
    </>
  );

  const zugang = (
    <>
      <Zeile {...z} id="email" titel="E-Mail" wert={user.email} stand={{ email: user.email ?? "" }}
        onSpeichern={async ({ email }) => {
          if (email === user.email) return;
          const { error } = await supabase.auth.updateUser({ email });
          if (error) throw error;
          toast({ variant: "erfolg", title: "Bestätigungsmail gesendet", description: "Bitte öffne den Link darin. Bis dahin gilt die alte Adresse." });
        }}
        felder={(e, s) => <>
          <p>Damit meldest du dich an. Die neue Adresse gilt erst, wenn du den Link in der Bestätigungsmail geöffnet hast.</p>
          {text("Neue E-Mail-Adresse", e.email, (email) => s({ email }), { type: "email", autoComplete: "email", required: true })}
        </>} />
      <Zeile {...z} id="passwort" titel="Passwort" wert="••••••••" stand={{ neu: "", nochmal: "" }}
        onSpeichern={async ({ neu, nochmal }) => {
          if (neu.length < PASSWORT_LAENGE) throw new Error(`Das Passwort braucht mindestens ${PASSWORT_LAENGE} Zeichen.`);
          if (neu !== nochmal) throw new Error("Die beiden Passwörter stimmen nicht überein.");
          const { error } = await supabase.auth.updateUser({ password: neu });
          if (error) throw error;
          toast({ variant: "erfolg", title: "Passwort geändert" });
        }}
        felder={(e, s) => <div className="zwei">
          {text(`Neues Passwort (mindestens ${PASSWORT_LAENGE} Zeichen)`, e.neu, (neu) => s({ neu }), { type: "password", autoComplete: "new-password" })}
          {text("Noch einmal", e.nochmal, (nochmal) => s({ nochmal }), { type: "password", autoComplete: "new-password" })}
        </div>} />
      <ClaudeVerbindung />
    </>
  );

  const zeltwort = zelte.length === 1 ? "1 Zelt" : `${zelte.length} Zelte`;
  const teile = ([
    { id: "du", titel: "Über dich", kurz: [p.display_name, p.city].filter(Boolean).join(", "), icon: User, inhalt: du },
    { id: "mitgliedschaft", titel: "Mitgliedschaft", kurz: [artZeigen && artName, p.entry_date && `seit ${p.entry_date.slice(0, 4)}`].filter(Boolean).join(", "), icon: Shield, inhalt: mitgliedschaft },
    { id: "ausruestung", titel: "Ausrüstung", kurz: an("zelte") ? `${zeltwort} und Darstellung` : "Darstellung", icon: Tent, inhalt: ausruestung },
    { id: "nachrichten", titel: "Benachrichtigungen", kurz: digest ? "E-Mail am Abend" : "E-Mail aus", icon: Bell, inhalt: nachrichten },
    { id: "zugang", titel: "Zugang", kurz: user.email ?? "", icon: KeyRound, inhalt: zugang },
  ] as { id: Teil; titel: string; kurz: string; icon: LucideIcon; inhalt: ReactNode }[]).filter((t) => t.inhalt);
  const teil = teile.find((t) => t.id === gewaehlt)?.id ?? (schmal && gewaehlt === "zu" ? null : "du");

  const fehlt: Fehlt[] = [
    !voll && { id: "name", kurz: "Name", satz: "Dein Name", teil: "du" },
    !p.phone && { id: "telefon", kurz: "Telefon", satz: "Deine Telefonnummer", teil: "du" },
    !(p.street && ort) && { id: "anschrift", kurz: "Anschrift", satz: "Deine Anschrift", teil: "du" },
    !p.birthdate && { id: "geburtstag", kurz: "Geburtstag", satz: "Dein Geburtstag", teil: "du" },
    kontakte.isSuccess && kontakte.data.length === 0 && { id: "notfall", kurz: "Notfallkontakt", satz: "Dein Notfallkontakt", teil: "du" },
    einwilligungenOffen > 0 && { id: "einwilligungen", kurz: "Einwilligungen", satz: "Deine Antwort zu den Einwilligungen", teil: "mitgliedschaft" },
  ].filter(Boolean) as Fehlt[];
  // „profile“ steckt schon in Name und Anschrift.
  const schritte = bereit ? aufgaben.filter((a) => !a.fertig && a.task !== "profile") : [];

  const oeffne = (f: Fehlt) => {
    setTeil(f.teil);
    setZeile(f.id);
    setTimeout(() => {
      const stelle = document.querySelector(`[data-angabe="${f.id}"]`);
      stelle?.scrollIntoView({ block: "center", behavior: "smooth" });
      stelle?.querySelector<HTMLElement>("input,textarea,button")?.focus({ preventScroll: true });
    }, 60);
  };
  const oeffneSchritt = (a: (typeof schritte)[number]) => {
    if (a.anchor === "profil-zelte" || a.anchor === "profil-darstellung") setTeil("ausruestung");
    else if (a.route) navigate(a.route);
  };

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf titel="Mein Profil" tour="start" />

        {fehlt.length + schritte.length > 0 && (
          <div className="fehlt-noch" data-tour="profil-checkliste">
            <h2>{fehlt.length === 1 && !schritte.length ? `${fehlt[0].satz} fehlt noch` : "Das fehlt noch"}</h2>
            <div>
              {fehlt.map((f) => <button key={f.id} type="button" onClick={() => oeffne(f)}>{fehlt.length === 1 && !schritte.length ? "Jetzt eintragen" : f.kurz}</button>)}
              {schritte.map((a) => (
                <span key={a.key}>
                  <button type="button" title={a.text} onClick={() => oeffneSchritt(a)}>{a.title}</button>
                  <button type="button" className="weg" aria-label={`${a.title} betrifft mich nicht`} title="Betrifft mich nicht" onClick={() => ausblenden(a.key)}><X size={17} /></button>
                </span>
              ))}
            </div>
          </div>
        )}

        {schmal ? (
          <div className="profil-falten">
            {teile.map((t) => {
              const auf = teil === t.id;
              return (
                <section key={t.id} className={auf ? "offen" : undefined}>
                  <button type="button" aria-expanded={auf} onClick={() => setTeil(auf ? null : t.id)}>
                    <i aria-hidden><t.icon size={21} /></i><span><b>{t.titel}</b><small>{t.kurz}</small></span>{auf ? <Minus size={22} aria-hidden /> : <Plus size={22} aria-hidden />}
                  </button>
                  {auf && <div className="profil-blatt">{t.inhalt}</div>}
                </section>
              );
            })}
          </div>
        ) : (
          <>
            <div className="profil-register" role="tablist" aria-label="Teile des Profils">
              {teile.map((t) => <button key={t.id} type="button" role="tab" id={`reiter-${t.id}`} aria-selected={teil === t.id} aria-controls="profil-blatt" onClick={() => setTeil(t.id)}>{t.titel}</button>)}
            </div>
            <div className="profil-blatt" id="profil-blatt" role="tabpanel" aria-labelledby={`reiter-${teil}`}>{teile.find((t) => t.id === teil)?.inhalt}</div>
          </>
        )}
      </div>
    </div>
  );
};

export default Profile;
