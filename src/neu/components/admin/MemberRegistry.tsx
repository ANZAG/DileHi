import HalteKnopf from "@/components/ui/HalteKnopf";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import {
  UserPlus, KeyRound, Search, ChevronRight, X,
  Upload, FileText, Trash2, RotateCcw, UserX, 
  ArrowUp, ArrowDown
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Rueckfrage } from "@/components/ui/rueckfrage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Hilfe } from "@/components/Hilfe";
import { useBeitragsstufen } from "@/hooks/useBeitragsstufen";
import { useWoerter } from "@/hooks/useBranding";
import { useDefaultRole } from "@/hooks/useDefaultRole";
import { mitgliedsartZeigen } from "@/lib/profilabschnitte";
import { invokeFunction } from "@/lib/functionError";
import MitgliederImport from "@/neu/components/admin/MitgliederImport";
import EinladungWeitergeben, { type EinladungsAntwort } from "@/components/admin/EinladungWeitergeben";
import { datumDe, heuteIso } from "@/lib/datum";
import {
  entzieheRollen,
  ladeAntragsdateien,
  ladeMitglieder,
  mitgliedSchluessel,
  trageAntragsdateiEin,
  useRollenkatalog,
  type Mitglied,
} from "@/daten/mitglieder";
import { sichererName } from "@/lib/dateiname";
import { legeDateiMitEintragAb } from "@/daten/ablage";
import { fehlermeldung } from "@/lib/fehlermeldung";
import { useDateiOeffnen } from "@/hooks/useDateiOeffnen";


type MemberData = Mitglied;

type Spalte = "display_name" | "role" | "email" | "city" | "seit";

/** Der volle Name; ohne Angaben im Profil der Anzeigename. */
const vollerName = (m: Mitglied) => `${m.first_name ?? ""} ${m.last_name ?? ""}`.trim() || m.display_name;

/**
 * Eine Kopfzelle, über die sich sortieren lässt. `aria-sort` sagt der
 * Vorlesesoftware, wonach die Tabelle gerade geordnet ist.
 */
function SortSpalte({ spalte, label, sortKey, sortDir, onSort }: {
  spalte: Spalte;
  label: string;
  sortKey: Spalte;
  sortDir: "asc" | "desc";
  onSort: (s: Spalte) => void;
}) {
  const aktiv = sortKey === spalte;
  const Pfeil = sortDir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={aktiv ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(spalte)} title={`Nach ${label} sortieren`}>
        {label}{aktiv && <Pfeil aria-hidden size={15} strokeWidth={2.2} />}
      </button>
    </th>
  );
}

const MemberRegistry = () => {
  const { user, hasPermission } = useAuth();
  const { toast } = useToast();
  const oeffneDatei = useDateiOeffnen();
  const darfZusatzrollen = hasPermission("roles.manage");
  const queryClient = useQueryClient();

  const { data: roleCatalog = [] } = useRollenkatalog();

  const roleLabel = (role: string) =>
    roleCatalog.find((r) => r.key === role)?.label ?? role;
  // Eine Hauptrolle hält jedes Mitglied genau einmal; Zusatzrollen kommen dazu.
  const hauptrollen = roleCatalog.filter((r) => !r.is_addon);
  const zusatzrollenKatalog = roleCatalog.filter((r) => r.is_addon);

  const [inviteEmail, setInviteEmail] = useState("");
  const [offeneEinladung, setOffeneEinladung] = useState<
    { email: string; link: string; grund: string | null } | null
  >(null);
  // Die Standardrolle kommt aus den Einstellungen: „mitglied“ gibt es in einer
  // Installation mit eigenen Rollennamen womoeglich gar nicht.
  const defaultRole = useDefaultRole();
  const [inviteRole, setInviteRole] = useState("");
  useEffect(() => {
    if (!inviteRole && defaultRole) setInviteRole(defaultRole);
  }, [defaultRole, inviteRole]);

  const [einladenOffen, setEinladenOffen] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"active" | "inactive">("active");
  const [sortKey, setSortKey] = useState<Spalte>("display_name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const [selectedMember, setSelectedMember] = useState<MemberData | null>(null);
  const [editRole, setEditRole] = useState("");
  const [editZusatz, setEditZusatz] = useState<string[]>([]);
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editEntryDate, setEditEntryDate] = useState("");
  const [editExitDate, setEditExitDate] = useState("");
  const [editArt, setEditArt] = useState("");
  const stufen = useBeitragsstufen();
  const woerter = useWoerter();
  const [editIsActive, setEditIsActive] = useState(true);

  const [deletingMember, setDeletingMember] = useState<MemberData | null>(null);
  const [reaktivierenFuer, setReaktivierenFuer] = useState<MemberData | null>(null);
  const [reassignTo, setReassignTo] = useState("");

  const { data: members = [], isLoading } = useQuery({
    queryKey: mitgliedSchluessel.liste(),
    // Wer keine Rolle mehr hat, erscheint als ausgetreten mit der Standardrolle.
    queryFn: () => ladeMitglieder(defaultRole),
  });

  /*
   * Die E-Mail-Adressen stehen in der Anmeldung, nicht im Profil, und kommen
   * aus einer Edge Function. Getrennt abgefragt, damit die Liste nicht auf
   * deren Kaltstart wartet und bei einem Ausfall nur eine Spalte fehlt.
   */
  const { data: emailMap = {} } = useQuery({
    queryKey: mitgliedSchluessel.emails(),
    queryFn: async (): Promise<Record<string, string>> => {
      const userIds = members.map((m) => m.user_id);
      if (userIds.length === 0) return {};
      const data = await invokeFunction<Record<string, string> | null>("manage-member", {
        body: { action: "get_emails", userIds },
      });
      return data ?? {};
    },
    enabled: members.length > 0,
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });

  const mitgliederMitMail = useMemo(
    () => members.map((m) => ({ ...m, email: emailMap[m.user_id] ?? "" })),
    [members, emailMap]
  );

  const { data: membershipFiles = [] } = useQuery({
    queryKey: mitgliedSchluessel.antragsdateien(selectedMember?.user_id),
    enabled: !!selectedMember,
    queryFn: () => ladeAntragsdateien(selectedMember!.user_id),
  });

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const gesucht = search.trim().toLowerCase();
  const treffer = mitgliederMitMail.filter((m) =>
    !gesucht || [m.display_name, vollerName(m), m.email].some((t) => t.toLowerCase().includes(gesucht)));
  const gruppen = { active: treffer.filter((m) => m.is_active), inactive: treffer.filter((m) => !m.is_active) };
  // Wer jemanden sucht, weiß oft nicht, dass die Person ausgetreten ist: Gibt es nur dort Treffer, stehen sie gleich da.
  const andere = filter === "active" ? "inactive" : "active";
  const gezeigt = gesucht && !gruppen[filter].length && gruppen[andere].length ? andere : filter;
  const seit = (m: MemberData) => (gezeigt === "active" ? m.entry_date : m.exit_date) || "";

  const filteredMembers = [...gruppen[gezeigt]]
    .sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      switch (sortKey) {
        case "display_name":
          return dir * vollerName(a).localeCompare(vollerName(b), "de");
        case "role":
          return dir * roleLabel(a.role).localeCompare(roleLabel(b.role), "de");
        case "email":
          return dir * (a.email || "").localeCompare(b.email || "", "de");
        case "city":
          return dir * (a.city || "").localeCompare(b.city || "", "de");
        case "seit":
          return dir * seit(a).localeCompare(seit(b));
        default:
          return 0;
      }
    });

  const inviteMember = useMutation({
    mutationFn: async () => {
      const antwort = await invokeFunction<EinladungsAntwort>("invite-member", {
        body: { email: inviteEmail, role: inviteRole },
      });
      return { antwort, email: inviteEmail };
    },
    onSuccess: ({ antwort, email }) => {
      queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.liste() });
      setInviteEmail("");
      if (antwort?.einladung) {
        // Kein Toast, der nach drei Sekunden weg ist: Der Link gilt einmalig
        // und wird nicht noch einmal erzeugt.
        setOffeneEinladung({ email, link: antwort.einladung, grund: antwort.mailFehler ?? null });
      } else {
        setOffeneEinladung(null);
        toast({ variant: "erfolg", title: "Einladung versendet" });
      }
    },
  });

  const updateMember = useMutation({
    mutationFn: async () => {
      if (!selectedMember) return;
      const userId = selectedMember.user_id;

      if (editDisplayName !== selectedMember.display_name) {
        await invokeFunction("manage-member", {
          body: { action: "update_profile", userId, displayName: editDisplayName },
        });
      }

      if (selectedMember.role !== editRole) {
        await invokeFunction("manage-member", {
          body: { action: "update_role", userId, role: editRole },
        });
      }

      for (const r of zusatzrollenKatalog) {
        const vorher = selectedMember.zusatzrollen.includes(r.key);
        const nachher = editZusatz.includes(r.key);
        if (vorher !== nachher) {
          await invokeFunction("manage-member", {
            body: { action: "set_addon", userId, role: r.key, granted: nachher },
          });
        }
      }

      await invokeFunction("manage-member", {
        body: {
          action: "update_membership",
          userId,
          entryDate: editEntryDate || null,
          exitDate: editExitDate || null,
          isActive: editIsActive,
          ...(editArt !== selectedMember.membership_type && { membershipType: editArt }),
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.liste() });
      setSelectedMember(null);
      toast({ variant: "erfolg", title: "Mitglied aktualisiert" });
    },
  });

  const deactivateMember = useMutation({
    mutationFn: async (m: MemberData) => {
      const today = heuteIso();
      // Erst das Austrittsdatum, dann die Rolle: Scheitert das Datum, darf die
      // Rolle nicht schon weg sein.
      await invokeFunction("manage-member", {
        body: { action: "update_membership", userId: m.user_id, exitDate: today, isActive: false },
      });
      await entzieheRollen(m.user_id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.liste() });
      setSelectedMember(null);
      toast({ title: "Mitglied deaktiviert", description: "Der Zugang zum Mitgliederbereich ist gesperrt." });
    },
  });

  const reactivateMember = useMutation({
    mutationFn: async (m: MemberData) => {
      await invokeFunction("manage-member", {
        body: { action: "update_role", userId: m.user_id, role: defaultRole },
      });
      await invokeFunction("manage-member", {
        body: { action: "update_membership", userId: m.user_id, exitDate: null, isActive: true },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.liste() });
      setSelectedMember(null);
      toast({ variant: "erfolg", title: "Mitglied reaktiviert", description: "Der Zugang zum Mitgliederbereich steht wieder offen." });
    },
  });

  const resetPassword = useMutation({
    mutationFn: async (userId: string) => {
      return await invokeFunction<{ email?: string }>("manage-member", {
        body: { action: "reset_password", userId },
      });
    },
    onSuccess: (data) => {
      toast({ variant: "erfolg", title: "Link verschickt", description: `${data?.email || "Das Mitglied"} bekommt eine Mail, um ein neues Passwort festzulegen.` });
    },
  });

  const deleteUser = useMutation({
    mutationFn: async () => {
      if (!deletingMember || !reassignTo) return;
      await invokeFunction("manage-member", {
        body: {
          action: "delete_user",
          userId: deletingMember.user_id,
          reassignToUserId: reassignTo,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.liste() });
      setDeletingMember(null);
      setReassignTo("");
      setSelectedMember(null);
      toast({ variant: "erfolg", title: "Benutzer gelöscht und Vorgänge übertragen" });
    },
  });

  const uploadMembershipFile = async (userId: string, file: File) => {
    if (!user) return;
    const path = `membership/${userId}/${Date.now()}_${sichererName(file.name)}`;
    try {
      await legeDateiMitEintragAb("internal-files", path, file, () =>
        trageAntragsdateiEin({ user_id: userId, name: file.name, storage_path: path, uploaded_by: user.id }));
    } catch (err) {
      toast({ title: "Nicht hochgeladen", description: fehlermeldung(err), variant: "destructive" });
      return;
    }
    queryClient.invalidateQueries({ queryKey: mitgliedSchluessel.antragsdateien(userId) });
    toast({ variant: "erfolg", title: "Mitgliedsantrag hochgeladen" });
  };

  const openMemberDetail = (m: MemberData) => {
    setSelectedMember(m);
    setEditRole(m.role);
    setEditZusatz(m.zusatzrollen);
    setEditDisplayName(m.display_name);
    setEditEntryDate(m.entry_date || "");
    setEditExitDate(m.exit_date || "");
    setEditArt(m.membership_type);
    setEditIsActive(m.is_active);
  };

  const contributionLabel = (val: string) => {
    const map: Record<string, string> = {
      jaehrlich: "Jährlich", halbjaehrlich: "Halbjährlich",
      vierteljaehrlich: "Vierteljährlich", monatlich: "Monatlich",
    };
    return map[val] || val || "–";
  };

  const formatDate = (d: string) => d ? datumDe(d) : "–";

  return (
    <div className="mitglieder">
      <div className="werkzeug">
        <div className="umschalter" role="group" aria-label="Welche Mitglieder">
          {([["active", "Aktiv"], ["inactive", "Ausgetreten"]] as const).map(([wert, text]) => (
            <button key={wert} type="button" aria-pressed={gezeigt === wert} onClick={() => setFilter(wert)}>
              {text} <span>{gruppen[wert].length}</span>
            </button>
          ))}
        </div>
        <label className="suche">
          <Search aria-hidden strokeWidth={1.7} />
          <input type="search" placeholder="Name oder E-Mail" aria-label="Mitglieder durchsuchen" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <MitgliederImport rollen={hauptrollen} standardRolle={inviteRole} />
        <button type="button" className="rund schwarz" data-name={einladenOffen ? "Schließen" : "Mitglied einladen"} aria-label="Mitglied einladen" aria-expanded={einladenOffen} onClick={() => setEinladenOffen(!einladenOffen)}>
          {einladenOffen ? <X aria-hidden strokeWidth={1.8} /> : <UserPlus aria-hidden strokeWidth={1.7} />}
        </button>
      </div>

      {einladenOffen && (
        <form className="einladung" onSubmit={(e) => { e.preventDefault(); if (inviteEmail && !inviteMember.isPending) inviteMember.mutate(); }}>
          <Input type="email" required autoFocus placeholder="E-Mail-Adresse" aria-label="E-Mail-Adresse der eingeladenen Person" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} />
          <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} aria-label="Rolle der eingeladenen Person" className="border border-input bg-background px-3">
            {hauptrollen.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
          <Hilfe k="einladung_rolle" />
          <Button type="submit" disabled={!inviteEmail || inviteMember.isPending}>Einladung senden</Button>
        </form>
      )}
      {offeneEinladung && (
        <EinladungWeitergeben email={offeneEinladung.email} link={offeneEinladung.link} grund={offeneEinladung.grund} />
      )}

      {isLoading ? (
        <p className="leer">Lade Mitglieder …</p>
      ) : filteredMembers.length === 0 ? (
        <p className="leer">{gesucht ? "Dazu gibt es niemanden." : gezeigt === "active" ? "Noch keine Mitglieder." : "Niemand ist ausgetreten."}</p>
      ) : (
        <table>
          <thead>
            <tr>
              {([
                ["display_name", "Name"],
                ["role", "Rolle"],
                ["email", "E-Mail"],
                ["city", "Ort"],
                ["seit", gezeigt === "active" ? "Eintritt" : "Austritt"],
              ] as const).map(([spalte, label]) => (
                <SortSpalte key={spalte} spalte={spalte} label={label} sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
              ))}
              <th aria-hidden />
            </tr>
          </thead>
          <tbody>
            {filteredMembers.map((m) => (
              <tr key={m.id} onClick={() => openMemberDetail(m)}>
                <th scope="row">
                  {/* Die Zeile reagiert auf die Maus; für die Tastatur ist der Name der Knopf. */}
                  <button type="button" onClick={(e) => { e.stopPropagation(); openMemberDetail(m); }}>{vollerName(m)}</button>
                </th>
                <td className={m.role && m.role !== defaultRole ? "amt" : undefined}>{[m.role, ...m.zusatzrollen].filter(Boolean).map(roleLabel).join(", ") || "–"}</td>
                <td>{m.email || "–"}</td>
                <td>{m.city || "–"}</td>
                <td>{formatDate(seit(m))}</td>
                <td aria-hidden><ChevronRight strokeWidth={1.7} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Dialog open={!!selectedMember} onOpenChange={(open) => !open && setSelectedMember(null)}>
        <DialogContent className="mitgliedfenster max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedMember?.display_name}
              {selectedMember && !selectedMember.is_active && (
                <Badge variant="destructive" className="text-xs">Ausgetreten</Badge>
              )}
            </DialogTitle>
            <DialogDescription>Änderungen an Name, Rolle und Daten gelten erst nach „Speichern“.</DialogDescription>
          </DialogHeader>

          {selectedMember && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Persönliche Daten</h3>
                <div className="stammdaten">
                  <span className="text-muted-foreground">Anzeigename</span>
                  <Input
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    aria-label="Anzeigename"
                  />
                  <span className="text-muted-foreground">Vor-/Nachname</span>
                  <span>{selectedMember.first_name || selectedMember.last_name ? `${selectedMember.first_name} ${selectedMember.last_name}`.trim() : "–"}</span>
                  <span className="text-muted-foreground">E-Mail</span>
                  <span className="break-all">{selectedMember.email || "–"}</span>
                  <span className="text-muted-foreground">Telefon</span>
                  <span>{selectedMember.phone || "–"}</span>
                  <span className="text-muted-foreground">Adresse</span>
                  <span>{selectedMember.street ? `${selectedMember.street}, ${selectedMember.zip} ${selectedMember.city}` : "–"}</span>
                  <span className="text-muted-foreground">Geburtsdatum</span>
                  <span>{formatDate(selectedMember.birthdate)}</span>
                  <span className="text-muted-foreground">Beitragszyklus</span>
                  <span>{contributionLabel(selectedMember.contribution_interval)}</span>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Mitgliedschaft verwalten</h3>
                <div className="space-y-3">
                  <div>
                    <label htmlFor="mr-role" className="text-xs text-muted-foreground">Rolle</label>
                    <select id="mr-role"
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                      className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm mt-1"
                    >
                      {hauptrollen.map((r) => (
                        <option key={r.key} value={r.key}>{r.label}</option>
                      ))}
                    </select>
                  </div>
                  {mitgliedsartZeigen(stufen.length) && (
                    <div>
                      <label htmlFor="mr-art" className="text-xs text-muted-foreground">{woerter.mitgliedsart}</label>
                      <select id="mr-art"
                        value={editArt}
                        onChange={(e) => setEditArt(e.target.value)}
                        className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm mt-1"
                      >
                        {!stufen.some((s) => s.key === editArt) && <option value={editArt} disabled>Bitte wählen</option>}
                        {stufen.filter((s) => s.is_active || s.key === selectedMember.membership_type).map((s) => (
                          <option key={s.key} value={s.key}>{s.label}{s.is_active ? "" : " (wird nicht mehr angeboten)"}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {darfZusatzrollen && zusatzrollenKatalog.map((r) => (
                    <label key={r.key} className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 accent-primary"
                        checked={editZusatz.includes(r.key)}
                        onChange={(e) => setEditZusatz((alt) =>
                          e.target.checked ? [...alt, r.key] : alt.filter((k) => k !== r.key))}
                      />
                      <span>
                        <span className="font-medium">{r.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {r.key === "websiteadmin"
                            ? "Zusätzlich zur Rolle: sieht in der Verwaltung auch die Technik – Erscheinungsbild, Module, Menü und Seitenaufbau, Einbindungen. Nur für jemanden, der sich darum kümmern mag."
                            : "Kommt zusätzlich zur Rolle hinzu."}
                        </span>
                      </span>
                    </label>
                  ))}
                  {/* Untereinander auf dem Handy: zwei Datumsfelder
                      nebeneinander sind dort je 150 px breit, und das reicht
                      fuer TT.MM.JJJJ samt Kalendersymbol nicht. */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="mr-join-date" className="text-xs text-muted-foreground">Eintrittsdatum</label>
                      <Input id="mr-join-date"
                        type="date"
                        value={editEntryDate}
                        onChange={(e) => setEditEntryDate(e.target.value)}
                        className="mt-1"
                      />
                    </div>
                    {!editIsActive && (
                      <div>
                        <label htmlFor="mr-leave-date" className="text-xs text-muted-foreground">Austrittsdatum</label>
                        <Input id="mr-leave-date"
                          type="date"
                          value={editExitDate}
                          onChange={(e) => setEditExitDate(e.target.value)}
                          className="mt-1"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Mitgliedsantrag</h3>
                {membershipFiles.length > 0 ? (
                  <div className="space-y-1">
                    {membershipFiles.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => oeffneDatei("internal-files", f.storage_path)}
                        className="flex items-center gap-2 text-sm text-primary hover:underline"
                      >
                        <FileText size={14} /> {f.name}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Noch kein Antrag hochgeladen</p>
                )}
                {/* `hidden` nahm das Feld aus der Tabulatorreihenfolge: Mit der
                    Tastatur war kein Antrag hochzuladen. */}
                <label className="inline-flex items-center gap-1 px-3 py-1.5 mt-2 text-xs rounded-md border hover:bg-muted cursor-pointer focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                  <Upload size={14} /> Antrag hochladen
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) uploadMembershipFile(selectedMember.user_id, file);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              <div className="pt-3 border-t space-y-2">
                {!editIsActive && selectedMember.is_active && (
                  <p className="text-xs text-destructive bg-destructive/10 rounded px-3 py-2">
                    Prüf das Austrittsdatum. Sobald der Austritt eingetragen ist, ist der Zugang zum Mitgliederbereich gesperrt.
                  </p>
                )}
                <div className="paar">
                  {!editIsActive && selectedMember.is_active
                    ? <HalteKnopf breit was="Zum Eintragen gedrückt halten" onGehalten={() => updateMember.mutate()} disabled={updateMember.isPending} />
                    : <Button className="flex-1" size="sm" onClick={() => updateMember.mutate()} disabled={updateMember.isPending}>Speichern</Button>}
                  <Button
                    className="flex-1"
                    size="sm"
                    variant="outline"
                    onClick={() => resetPassword.mutate(selectedMember.user_id)}
                    disabled={resetPassword.isPending}
                  >
                    <KeyRound size={14} /> Passwort-Link senden
                  </Button>
                </div>
                <div className="paar">
                  {selectedMember.is_active ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1 text-destructive border-destructive/30 hover:bg-destructive/10"
                      onClick={() => {
                        const today = heuteIso();
                        setEditIsActive(false);
                        if (!editExitDate) setEditExitDate(today);
                      }}
                      disabled={deactivateMember.isPending}
                    >
                      <UserX size={14} /> Deaktivieren
                    </Button>
                  ) : (
                    <Button
                      className="flex-1"
                      size="sm"
                      variant="outline"
                      aria-expanded={reaktivierenFuer === selectedMember}
                      onClick={() => setReaktivierenFuer(reaktivierenFuer === selectedMember ? null : selectedMember)}
                      disabled={reactivateMember.isPending}
                    >
                      <RotateCcw size={14} /> Reaktivieren
                    </Button>
                  )}
                  {selectedMember.user_id !== user?.id && (
                    <Button
                      className="flex-1"
                      size="sm"
                      variant="destructive"
                      onClick={() => setDeletingMember(selectedMember)}
                    >
                      <Trash2 size={14} /> Löschen
                    </Button>
                  )}
                </div>
                {!selectedMember.is_active && reaktivierenFuer === selectedMember && (
                  <Rueckfrage
                    frage={`${selectedMember.display_name} reaktivieren?`}
                    hinweis="Es kann sich danach wieder anmelden und bekommt die Standardrolle – eine frühere Rolle musst du neu vergeben."
                    bestaetigen="Ja, reaktivieren"
                    gefaehrlich={false}
                    onBestaetigen={() => {
                      setReaktivierenFuer(null);
                      reactivateMember.mutate(selectedMember);
                    }}
                    onAbbrechen={() => setReaktivierenFuer(null)}
                  />
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!deletingMember} onOpenChange={(open) => { if (!open) { setDeletingMember(null); setReassignTo(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Benutzer endgültig löschen</DialogTitle>
            <DialogDescription>
              <strong>{deletingMember?.display_name}</strong> wird unwiderruflich gelöscht.
              Was die Person angelegt hat, etwa Ankündigungen, Termine oder Quellen, geht auf das Mitglied über, das du unten wählst. Genehmigte und erstattete Auslagen bleiben ohne Namen in der Kasse, eingereichte und abgelehnte werden gelöscht. Ist sie nur ausgetreten, nimm lieber „Deaktivieren“ – dann bleibt sie im Register.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label htmlFor="mr-transfer" className="text-sm font-medium">Vorgänge übertragen auf:</label>
              <select id="mr-transfer"
                value={reassignTo}
                onChange={(e) => setReassignTo(e.target.value)}
                className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm mt-1"
              >
                <option value="">– Mitglied wählen –</option>
                {members
                  .filter((m) => m.user_id !== deletingMember?.user_id && m.is_active)
                  .sort((a, b) => a.display_name.localeCompare(b.display_name, "de"))
                  .map((m) => (
                    <option key={m.user_id} value={m.user_id}>{m.display_name}</option>
                  ))}
              </select>
            </div>
          </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setDeletingMember(null); setReassignTo(""); }}>
                Abbrechen
              </Button>
              <HalteKnopf disabled={!reassignTo || deleteUser.isPending} onGehalten={() => deleteUser.mutate()} />
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MemberRegistry;
