import { useState, useEffect, useCallback, useMemo } from "react";
import { EINBLENDEN_SEITE } from "@/lib/einblenden";
import { supabase } from "@/integrations/supabase/client";
import { alsJson } from "@/lib/json";
import { useAuth } from "@/hooks/useAuth";
import PushToggle from "@/components/PushToggle";
import { Save, Loader2, FileText, Trash2, Download, KeyRound, MapPin, Tent, Plus, Bell } from "lucide-react";
import { Seitenkopf } from "@/components/intern/Seitenkopf";
import ErsteSchritte from "@/components/onboarding/ErsteSchritte";
import { Hilfe } from "@/components/Hilfe";
import { Link } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SofortGespeichert } from "@/components/SofortGespeichert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PersonaEditor from "@/components/personas/PersonaEditor";
import MeineNachweise from "@/components/nachweise/MeineNachweise";
import MeineEinwilligungen from "@/components/einwilligungen/MeineEinwilligungen";
import FormFieldRenderer from "@/components/event-forms/FormFieldRenderer";
import { useProfilfelder, bereichAn, freieFelder } from "@/hooks/useProfilfelder";
import { useBeitragsmodell } from "@/hooks/useBeitragsmodell";
import { useBeitragsstufen } from "@/hooks/useBeitragsstufen";
import { useModule } from "@/hooks/useModule";
import { beitragseinzugZeigen, mitgliedsartZeigen } from "@/lib/profilabschnitte";
import { useWoerter } from "@/hooks/useBranding";
import { REIHE, REIHE_BUENDIG, SEITE, SPALTE } from "@/lib/layout";
import { geocodeOrt } from "@/lib/geocode";
import {
  aendereProfil,
  ladeAntragsdateien,
  ladeProfil,
  ladeZelte,
  legeZeltAn,
  loescheZelt,
  mitgliedSchluessel,
} from "@/daten/mitglieder";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { Feld } from "@/components/ui/feld";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { VerlassenSchutz } from "@/components/ui/verlassenSchutz";
import { useWegklappen, Wegklappen } from "@/components/ui/wegklappen";

const TENT_TYPE_OPTIONS = [
  { value: "speichenrad", label: "Speichenrad", shape: "circle" },
  { value: "doppelspeichenrad", label: "Doppelspeichenrad", shape: "rect" },
  { value: "kegelzelt", label: "Kegelzelt", shape: "circle" },
  { value: "a_tent", label: "A-Tent", shape: "rect" },
];

interface MemberTent {
  id: string;
  user_id: string;
  name: string;
  tent_type: string;
  shape: string;
  diameter: number | null;
  length: number | null;
  width: number | null;
  guy_rope: number;
}

/**
 * Das native Auswahlfeld sieht aus wie `Input` und hat denselben Fokusrahmen.
 * Für die Liste selbst ist das native Feld auf dem Handy besser als ein
 * nachgebautes.
 */
const AUSWAHL =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

/** Kästchen mit sichtbarem Fokusrahmen. */
const KAESTCHEN =
  "mt-0.5 h-4 w-4 rounded border-input ring-offset-background " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

type Profil = Awaited<ReturnType<typeof ladeProfil>>;

/**
 * Die Formularwerte, die zu einem gespeicherten Profil gehören.
 *
 * Dient zweimal: als Ausgangsstand des Formulars und als Vergleich dafür, ob
 * seitdem etwas geändert wurde.
 */
function ausProfil(p: Profil | null | undefined) {
  return {
    displayName: p?.display_name || "",
    salutation: p?.salutation || "",
    firstName: p?.first_name || "",
    lastName: p?.last_name || "",
    street: p?.street || "",
    zip: p?.zip || "",
    city: p?.city || "",
    birthdate: p?.birthdate || "",
    phone: p?.phone || "",
    membershipType: p?.membership_type || "aktiv",
    contributionInterval: p?.contribution_interval || "jaehrlich",
    entryDate: p?.entry_date || "",
    exitDate: p?.exit_date || "",
    isActive: p?.is_active ?? true,
    showOnMap: p?.show_on_map ?? false,
    notifyDigest: (p as { notify_digest?: boolean } | null | undefined)?.notify_digest ?? true,
    // Füllen Anmeldeformulare für Veranstaltungen vor.
    diet: p?.diet || "",
    allergies: p?.allergies || "",
  };
}

const Profile = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => ausProfil(null));
  const setField = useCallback(<K extends keyof typeof form>(key: K, value: typeof form[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const [saving, setSaving] = useState(false);

  const [showAddTent, setShowAddTent] = useState(false);
  const [tentName, setTentName] = useState("");
  const [zeltLoeschen, setZeltLoeschen] = useState<string | null>(null);
  const { wegklappen, istWeg } = useWegklappen();
  const [tentType, setTentType] = useState("kegelzelt");
  const [tentDiameter, setTentDiameter] = useState("");
  const [tentLength, setTentLength] = useState("");
  const [tentWidth, setTentWidth] = useState("");
  const [tentGuyRope, setTentGuyRope] = useState("0");

  const { data: profileData } = useQuery({
    queryKey: mitgliedSchluessel.profil(user?.id),
    enabled: !!user,
    queryFn: () => ladeProfil(user!.id),
  });

  const { data: profilfelder = [] } = useProfilfelder();
  const { data: module } = useModule();
  const woerter = useWoerter();

  // Die eigene Beitragsstufe bleibt auswählbar, auch wenn sie ausgelaufen ist –
  // sonst änderte das Formular sie beim Speichern stillschweigend.
  const { arten, modell } = useBeitragsmodell();
  const alleStufen = useBeitragsstufen();

  // Wann diese beiden Felder erscheinen, regelt src/lib/profilabschnitte.ts.
  const beitraegeAn = beitragseinzugZeigen(module, modell);

  // Die Überschrift „Gilt sofort“ darf nicht allein stehen: Jeder Kasten
  // darunter hängt an einem Modul, das der Verein abschalten kann.
  const sofortGruppe =
    bereichAn(profilfelder, "zelte", module) ||
    bereichAn(profilfelder, "einwilligungen", module) ||
    bereichAn(profilfelder, "darstellung", module) ||
    bereichAn(profilfelder, "nachweise", module);
  const mitgliedsarten = useMemo(() => {
    const liste = arten.map((a) => ({ key: a.key, label: a.label, ausgelaufen: false }));
    const eigene = form.membershipType;
    if (eigene && !liste.some((a) => a.key === eigene)) {
      liste.push({
        key: eigene,
        label: alleStufen.find((s) => s.key === eigene)?.label ?? eigene,
        ausgelaufen: true,
      });
    }
    return liste;
  }, [arten, alleStufen, form.membershipType]);

  // Antworten auf die frei zusammengestellten Profilfelder.
  const [extra, setExtra] = useState<Record<string, unknown>>({});

  const gespeichertesExtra = useMemo(() => {
    const roh = (profileData as { extra?: unknown } | null)?.extra;
    return roh && typeof roh === "object" && !Array.isArray(roh)
      ? (roh as Record<string, unknown>)
      : {};
  }, [profileData]);

  useEffect(() => setExtra(gespeichertesExtra), [gespeichertesExtra]);

  useEffect(() => {
    if (profileData) setForm(ausProfil(profileData));
  }, [profileData]);

  // Was auf der Seite steht, aber noch nicht in der Datenbank. Die Kästen, die
  // sofort schreiben (Einwilligungen, Zelte, Nachweise, Darstellungen), zählen
  // hier nicht mit – die sind schon durch.
  const geaendert =
    JSON.stringify(form) !== JSON.stringify(ausProfil(profileData)) ||
    JSON.stringify(extra) !== JSON.stringify(gespeichertesExtra);

  const { data: membershipFiles = [] } = useQuery({
    queryKey: mitgliedSchluessel.antragsdateien(user?.id),
    enabled: !!user,
    queryFn: () => ladeAntragsdateien(user!.id),
  });

  const { data: myTents = [] } = useQuery({
    queryKey: mitgliedSchluessel.zelteVon(user?.id),
    enabled: !!user,
    queryFn: async (): Promise<MemberTent[]> => ladeZelte(user!.id),
  });

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      // Gespeicherte Koordinaten bleiben, solange es keine neuen gibt – auch wenn
      // Nominatim langsam oder nicht erreichbar ist.
      let mapLat: number | null = profileData?.map_lat ?? null;
      let mapLng: number | null = profileData?.map_lng ?? null;
      let geocodeFailed = false;

      if (form.showOnMap && (form.zip || form.city)) {
        const addressChanged =
          form.zip !== (profileData?.zip || "") ||
          form.city !== (profileData?.city || "");
        const missingCoords = mapLat == null || mapLng == null;

        if (addressChanged || missingCoords) {
          // Eine Störung bei Nominatim zählt wie „nicht gefunden“.
          const coords = await geocodeOrt(form.zip, form.city).catch(() => null);
          if (coords) {
            mapLat = coords.lat;
            mapLng = coords.lng;
          } else {
            geocodeFailed = true;
          }
        }
      }

      await aendereProfil(user.id, {
        display_name: form.displayName,
        salutation: form.salutation,
        first_name: form.firstName,
        last_name: form.lastName,
        street: form.street,
        zip: form.zip,
        city: form.city,
        birthdate: form.birthdate || null,
        phone: form.phone,
        membership_type: form.membershipType,
        contribution_interval: form.contributionInterval,
        extra: alsJson(extra),
        show_on_map: form.showOnMap,
        notify_digest: form.notifyDigest,
        map_lat: form.showOnMap ? mapLat : null,
        map_lng: form.showOnMap ? mapLng : null,
        diet: form.diet || null,
        allergies: form.allergies || null,
      });

      if (geocodeFailed) {
        toast({
          title: "Profil gespeichert",
          description: "Der Wohnort konnte nicht auf der Karte eingetragen werden. Bitte prüfe Postleitzahl und Ort.",
          variant: "destructive",
        });
      } else {
        toast({ variant: "erfolg", title: "Profil gespeichert" });
      }
    } catch (err) {
      toast({ title: "Fehler", description: fehlermeldung(err), variant: "destructive" });
    }
    setSaving(false);
  };

  const downloadFile = async (file: { storage_path: string }) => {
    const { data } = await supabase.storage.from("internal-files").createSignedUrl(file.storage_path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  const addTent = async () => {
    if (!user || !tentName) return;
    const selectedType = TENT_TYPE_OPTIONS.find((t) => t.value === tentType);
    const shape = selectedType?.shape || "circle";
    try {
      await legeZeltAn({
        user_id: user.id,
        name: tentName,
        tent_type: tentType,
        shape,
        diameter: shape === "circle" && tentDiameter ? Number(tentDiameter) : null,
        length: shape === "rect" && tentLength ? Number(tentLength) : null,
        width: shape === "rect" && tentWidth ? Number(tentWidth) : null,
        guy_rope: Number(tentGuyRope) || 0,
      });
    } catch (error) {
      toast({ title: "Fehler", description: (error as { message: string }).message, variant: "destructive" });
      return;
    }
    queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.zelte() });
    setShowAddTent(false);
    setTentName("");
    setTentType("kegelzelt");
    setTentDiameter("");
    setTentLength("");
    setTentWidth("");
    setTentGuyRope("0");
    toast({ variant: "erfolg", title: "Zelt hinzugefügt" });
  };

  const deleteTent = async (tentId: string) => {
    const geloescht = await loescheZelt(tentId).then(
      () => true,
      (error: { message: string }) => {
        toast({ title: "Fehler", description: error.message, variant: "destructive" });
        return false;
      },
    );
    const neuLaden = () => queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.zelte() });
    if (geloescht) await wegklappen(tentId, neuLaden);
    else neuLaden();
  };

  const selectedTentShape = TENT_TYPE_OPTIONS.find((t) => t.value === tentType)?.shape || "circle";

  return (
    <div className={SEITE}>
      <div className={EINBLENDEN_SEITE}>
        <Seitenkopf titel="Mein Profil" tour="start" />
        <VerlassenSchutz aktiv={geaendert} className="mb-6 rounded-lg border bg-card p-4" />

        <ErsteSchritte />

        {/*
          Drei Gruppen, weil zwei Arten von Kasten nebeneinanderstanden: die
          einen schreibt erst der Knopf unten, die anderen schon beim Klick.
          Innerhalb der ersten Gruppe steht oben, was man oft aendert.

          Die Spalten sind hier von Hand vergeben und nicht vom Browser
          ausgeglichen: Welcher Kasten links steht und welcher rechts, ergibt
          erst die durchgehenden Kanten. Auf schmalen Bildschirmen laufen sie
          untereinander, linke Spalte zuerst.
        */}
        <h2 className="font-serif text-xl font-semibold mt-10 mb-4">Deine Angaben</h2>
        <div className={REIHE_BUENDIG}>
            <div data-tour="profil-daten" className="p-6 rounded-lg border bg-card space-y-4">
              <h3 className="font-serif text-lg font-semibold">Persönliche Daten</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="profile-salutation" className="text-sm font-medium mb-1.5 block">Anrede</label>
                  <select
                    id="profile-salutation"
                    autoComplete="honorific-prefix"
                    value={form.salutation}
                    onChange={(e) => setField("salutation", e.target.value)}
                    className={AUSWAHL}
                  >
                    <option value="">–</option>
                    <option value="Herr">Herr</option>
                    <option value="Frau">Frau</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="profile-display-name" className="text-sm font-medium mb-1.5 block">Anzeigename</label>
                  <Input
                    id="profile-display-name"
                    autoComplete="nickname"
                    value={form.displayName}
                    onChange={(e) => setField("displayName", e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="profile-first-name" className="text-sm font-medium mb-1.5 block">Vorname</label>
                  <Input
                    id="profile-first-name"
                    autoComplete="given-name"
                    value={form.firstName}
                    onChange={(e) => setField("firstName", e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="profile-last-name" className="text-sm font-medium mb-1.5 block">Nachname</label>
                  <Input
                    id="profile-last-name"
                    autoComplete="family-name"
                    value={form.lastName}
                    onChange={(e) => setField("lastName", e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="profile-street" className="text-sm font-medium mb-1.5 block">Straße und Hausnummer</label>
                <Input
                    id="profile-street"
                    autoComplete="street-address"
                  value={form.street}
                  onChange={(e) => setField("street", e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="profile-zip" className="text-sm font-medium mb-1.5 block">PLZ</label>
                  <Input
                    id="profile-zip"
                    autoComplete="postal-code" inputMode="numeric"
                    value={form.zip}
                    onChange={(e) => setField("zip", e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="profile-city" className="text-sm font-medium mb-1.5 block">Wohnort</label>
                  <Input
                    id="profile-city"
                    autoComplete="address-level2"
                    value={form.city}
                    onChange={(e) => setField("city", e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="profile-birthdate" className="text-sm font-medium mb-1.5 block">Geburtsdatum</label>
                  <Input
                    id="profile-birthdate"
                    autoComplete="bday"
                    type="date"
                    value={form.birthdate}
                    onChange={(e) => setField("birthdate", e.target.value)}
                    className="max-h-10 appearance-none [&::-webkit-date-and-time-value]:text-left"
                  />
                </div>
                <div>
                  <label htmlFor="profile-phone" className="text-sm font-medium mb-1.5 block">Telefon / Handy</label>
                  <Input
                    id="profile-phone"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => setField("phone", e.target.value)}
                  />
                </div>
              </div>
            </div>
          <div className={SPALTE}>
              {bereichAn(profilfelder, "karte", module) && (
      <div className="p-6 rounded-lg border bg-card space-y-3">
                  <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
                    <MapPin size={18} /> Mitgliederkarte<Hilfe k="karte_sichtbar" />
                  </h3>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.showOnMap}
                      onChange={(e) => setField("showOnMap", e.target.checked)}
                      className={KAESTCHEN}
                    />
                    <div>
                      <span className="text-sm font-medium">Meinen Wohnort auf der Mitgliederkarte anzeigen</span>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Dein Anzeigename und Wohnort (nicht die genaue Adresse) werden für andere Mitglieder auf einer Karte sichtbar.
                      </p>
                    </div>
                  </label>
                  {form.showOnMap && (!form.zip && !form.city) && (
                    <p className="text-xs text-destructive">Bitte trage oben PLZ und Wohnort ein, damit dein Standort angezeigt werden kann.</p>
                  )}
                </div>
              )}

              <div className="p-6 rounded-lg border bg-card space-y-3 lg:flex-1">
                <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
                  <Bell size={18} /> Benachrichtigungen
                </h3>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.notifyDigest}
                    onChange={(e) => setField("notifyDigest", e.target.checked)}
                    className={KAESTCHEN}
                  />
                  <div>
                    <span className="text-sm font-medium">Tägliche Zusammenfassung per E-Mail</span>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Eine Mail am Abend, wenn es Neues gibt. Gesammelt, nicht einzeln.
                      Die Glocke oben in der Leiste bleibt davon unberührt.
                    </p>
                  </div>
                </label>

                <PushToggle />
              </div>
          </div>
        </div>

        {/* Eigener Abstand: `REIHE` setzt ihn zwischen ihre Spalten, nicht
            zwischen zwei Reihen. */}
        <div className={`${REIHE} mt-6`}>
          <div className={SPALTE}>
              {bereichAn(profilfelder, "ernaehrung", module) && (
      <div className="p-6 rounded-lg border bg-card space-y-4">
                  <div>
                    <h3 className="font-serif text-lg font-semibold">Ernährung<Hilfe k="ernaehrung" /></h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Wird bei Veranstaltungsanmeldungen automatisch vorausgefüllt.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="profile-diet" className="text-sm font-medium mb-1.5 block">Ernährungspräferenz</label>
                      <select
                        id="profile-diet"
                        value={form.diet}
                        onChange={(e) => setField("diet", e.target.value)}
                        className={AUSWAHL}
                      >
                        <option value="">– keine Angabe –</option>
                        <option value="Keine Einschränkung">Keine Einschränkung</option>
                        <option value="Vegetarisch">Vegetarisch</option>
                        <option value="Vegan">Vegan</option>
                      </select>
                    </div>
                  </div>
                  {/* Mehrzeilig: Eine vollständige Liste wird schnell ein paar
                      Zeilen lang, und einzeilig ließe sie sich nicht nachlesen. */}
                  <div>
                    <label htmlFor="profile-allergies" className="text-sm font-medium mb-1.5 block">Allergien / Unverträglichkeiten</label>
                    <Textarea
                      id="profile-allergies"
                      rows={3}
                      value={form.allergies}
                      onChange={(e) => setField("allergies", e.target.value)}
                      placeholder="z.B. Nüsse, Laktose …"
                    />
                  </div>
                </div>
              )}

              {freieFelder(profilfelder).length > 0 && (
                <div className="p-6 rounded-lg border bg-card space-y-4">
                  <h3 className="font-serif text-lg font-semibold">Weitere Angaben</h3>
                  {freieFelder(profilfelder).map((feld) => (
                    <FormFieldRenderer
                      key={feld.id}
                      field={feld}
                      value={extra[feld.id]}
                      onChange={(v) => setExtra((p) => ({ ...p, [feld.id]: v }))}
                    />
                  ))}
                </div>
              )}
          </div>
            <div data-tour="profil-mitgliedschaft" className="p-6 rounded-lg border bg-card space-y-4">
              <h3 className="font-serif text-lg font-semibold">{woerter.mitgliedschaft}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {mitgliedsartZeigen(mitgliedsarten.length) && (
                <div>
                  <label htmlFor="profile-membership" className="text-sm font-medium mb-1.5 block">{woerter.mitgliedsart}<Hilfe k="mitgliedsart" /></label>
                  <select
                    id="profile-membership"
                    value={form.membershipType}
                    onChange={(e) => setField("membershipType", e.target.value)}
                    className={AUSWAHL}
                  >
                    {mitgliedsarten.map((a) => (
                      <option key={a.key} value={a.key}>
                        {a.label}
                        {a.ausgelaufen ? " (wird nicht mehr angeboten)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                )}
                {beitraegeAn && (
                <div>
                  <label htmlFor="profile-payment" className="text-sm font-medium mb-1.5 block">Beitragseinzug<Hilfe k="beitragsintervall" /></label>
                  <select
                    id="profile-payment"
                    value={form.contributionInterval}
                    onChange={(e) => setField("contributionInterval", e.target.value)}
                    className={AUSWAHL}
                  >
                    <option value="jaehrlich">Jährlich</option>
                    <option value="halbjaehrlich">Halbjährlich</option>
                  </select>
                </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="profile-join-date" className="text-sm font-medium mb-1.5 block">Eintrittsdatum</label>
                  <Input
                    id="profile-join-date"
                    type="date"
                    value={form.entryDate}
                    disabled
                    className="max-h-10 bg-muted cursor-not-allowed appearance-none [&::-webkit-date-and-time-value]:text-left"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Wird von {woerter.leitungsgruppe} eingetragen</p>
                </div>
                {!form.isActive && (
                  <div>
                    <label htmlFor="profile-leave-date" className="text-sm font-medium mb-1.5 block">Austrittsdatum</label>
                    <Input
                      id="profile-leave-date"
                      type="date"
                      value={form.exitDate}
                      disabled
                      className="max-h-10 bg-muted cursor-not-allowed appearance-none [&::-webkit-date-and-time-value]:text-left"
                    />
                    <p className="text-xs text-muted-foreground mt-1">Wird von {woerter.leitungsgruppe} eingetragen</p>
                  </div>
                )}
              </div>
              {!form.isActive && (
                <p className="text-sm text-destructive font-medium">Mitgliedschaft beendet</p>
              )}
            </div>
        </div>

        {sofortGruppe && (
          <>
            <h2 className="font-serif text-xl font-semibold mt-10 mb-4">Sofort gespeichert</h2>
          <div className={REIHE}>
            <div className={SPALTE}>
                {bereichAn(profilfelder, "zelte", module) && (
        <div data-tour="profil-zelte" className="p-6 rounded-lg border bg-card space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
                        <Tent size={18} /> Meine Zelte<Hilfe k="zeltmasse" />
                      </h3>
                      <SofortGespeichert />
                      <Button variant="outline" size="sm" onClick={() => setShowAddTent(true)}>
                        <Plus size={14} className="mr-1" /> Zelt
                      </Button>
                    </div>
                    {myTents.length === 0 && !showAddTent && (
                      <p className="text-sm text-muted-foreground">Noch keine Zelte hinterlegt. Trage deine Zelte hier ein, damit sie bei Veranstaltungsumfragen automatisch zur Auswahl stehen.</p>
                    )}
                    {myTents.map((tent) => {
                      const typeLabel = TENT_TYPE_OPTIONS.find((t) => t.value === tent.tent_type)?.label || tent.tent_type;
                      const dimStr = tent.shape === "circle" && tent.diameter
                        ? `Ø${tent.diameter}m`
                        : tent.length && tent.width
                          ? `${tent.length}×${tent.width}m`
                          : "";
                      return (
                        <Wegklappen key={tent.id} weg={istWeg(tent.id)}>
                          <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded border bg-background">
                            <div>
                              <span className="text-sm font-medium">{tent.name || typeLabel}</span>
                              <span className="text-xs text-muted-foreground ml-2">{typeLabel} {dimStr}</span>
                              {tent.guy_rope > 0 && <span className="text-xs text-muted-foreground ml-1">(Absp. {tent.guy_rope}m)</span>}
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              aria-label={`Zelt „${tent.name || typeLabel}“ löschen`}
                              aria-expanded={zeltLoeschen === tent.id}
                              onClick={() => setZeltLoeschen(zeltLoeschen === tent.id ? null : tent.id)}
                            >
                              <Trash2 size={14} className="text-destructive" />
                            </Button>
                            {/* Ein gelöschtes Zelt ist sofort weg; es gibt weder Papierkorb noch Zurück. */}
                            {zeltLoeschen === tent.id && (
                              <Rueckfrage
                                className="basis-full border-t pt-2"
                                frage={`Zelt „${tent.name || typeLabel}“ löschen?`}
                                onBestaetigen={() => { setZeltLoeschen(null); deleteTent(tent.id); }}
                                onAbbrechen={() => setZeltLoeschen(null)}
                              />
                            )}
                          </div>
                        </Wegklappen>
                      );
                    })}

                    {showAddTent && (
                      <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <Feld label="Name" labelClassName="text-sm">
                              <Input value={tentName} onChange={(e) => setTentName(e.target.value)} placeholder="z.B. Mein Speichenrad" />
                            </Feld>
                          </div>
                          <div>
                            <Feld label="Zelttyp" labelClassName="text-sm">
                              <Select value={tentType} onValueChange={setTentType}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  {TENT_TYPE_OPTIONS.map((t) => (
                                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </Feld>
                          </div>
                        </div>
                        {selectedTentShape === "circle" && (
                          <div>
                            <Feld label="Durchmesser (m)" labelClassName="text-sm">
                              <Input type="number" step="0.1" value={tentDiameter} onChange={(e) => setTentDiameter(e.target.value)} placeholder="z.B. 5" />
                            </Feld>
                          </div>
                        )}
                        {selectedTentShape === "rect" && (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <Feld label="Länge (m)" labelClassName="text-sm">
                                <Input type="number" step="0.1" value={tentLength} onChange={(e) => setTentLength(e.target.value)} />
                              </Feld>
                            </div>
                            <div>
                              <Feld label="Breite (m)" labelClassName="text-sm">
                                <Input type="number" step="0.1" value={tentWidth} onChange={(e) => setTentWidth(e.target.value)} />
                              </Feld>
                            </div>
                          </div>
                        )}
                        <div>
                          <Feld label="Abspannung (m)" labelClassName="text-sm">
                            <Input type="number" step="0.1" value={tentGuyRope} onChange={(e) => setTentGuyRope(e.target.value)} placeholder="0" />
                          </Feld>
                          <p className="text-xs text-muted-foreground mt-1">Radius der Abspannung (0 wenn keine)</p>
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" onClick={addTent} disabled={!tentName}>Hinzufügen</Button>
                          <Button size="sm" variant="outline" onClick={() => setShowAddTent(false)}>Abbrechen</Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Darstellungssteckbrief, nur intern sichtbar */}
                {bereichAn(profilfelder, "darstellung", module) && <PersonaEditor />}

                {bereichAn(profilfelder, "nachweise", module) && <MeineNachweise />}
            </div>
              {/* Nur für gemeinnützige Vereine */}
              {bereichAn(profilfelder, "einwilligungen", module) && <MeineEinwilligungen />}
          </div>
          </>
        )}

        <h2 className="font-serif text-xl font-semibold mt-10 mb-4">Zugang und Unterlagen</h2>
        <div className={REIHE}>
            <div className="p-6 rounded-lg border bg-card space-y-3">
              <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
                <KeyRound size={18} /> Zugangsdaten
              </h3>
              <p className="text-sm text-muted-foreground">
                E-Mail-Adresse und Passwort stehen auf einer eigenen Seite. Sie sind keine
                Mitgliedsdaten, sondern die Anmeldung – ein Fehler dort sperrt aus.
              </p>
              <Button asChild variant="outline" size="sm">
                <Link to="/intern/konto">E-Mail und Passwort ändern</Link>
              </Button>
            </div>
            {bereichAn(profilfelder, "antrag", module) && membershipFiles.length > 0 && (
              <div className="p-6 rounded-lg border bg-card space-y-3">
                <h3 className="font-serif text-lg font-semibold flex items-center gap-2">
                  <FileText size={18} /> Mitgliedsantrag
                </h3>
                {membershipFiles.map((file) => (
                  <div key={file.id} className="flex items-center justify-between p-2 rounded border bg-background">
                    <span className="text-sm truncate">{file.name}</span>
                    <button
                      onClick={() => downloadFile(file)}
                      aria-label={`${file.name} herunterladen`}
                      className="text-muted-foreground hover:text-foreground p-1"
                    >
                      <Download size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
        </div>

        {/* Bleibt am unteren Rand stehen: Der Knopf gehört zur ganzen Seite,
            nicht zu dem Kasten, unter dem er im zweispaltigen Satz landet. */}
        <div className="sticky bottom-0 z-10 -mx-4 mt-6 flex items-center gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur">
          <p
            role="status"
            className={`text-sm ${geaendert ? "font-medium text-foreground" : "text-muted-foreground"}`}
          >
            {geaendert ? "Noch nicht gespeichert" : "Alles gespeichert"}
          </p>
          <button
            onClick={handleSave}
            disabled={saving}
            className="ml-auto h-10 rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Speichern
          </button>
        </div>
      </div>
    </div>
  );
};

export default Profile;
