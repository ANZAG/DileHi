import { SEITENTEXTE, type Sprache } from "@/lib/sprachen.mjs";

/**
 * Die festen Worte der öffentlichen Seite in allen drei Sprachen.
 *
 * Gemeint ist nur der Rahmen: Kopf, Fuss, Sprachwahl, Kontaktformular,
 * Fehlerseite. Was der Verein selbst schreibt – Seiten, Menüpunkte,
 * Untertitel –, steht in der Datenbank und wird dort übersetzt. Der
 * Mitgliederbereich bleibt deutsch und braucht diese Datei nicht.
 *
 * Deutsch ist das Original: Sein Aufbau ist der Typ, an dem sich die beiden
 * anderen messen. Fehlt in einer Sprache ein Wort, meldet es der Übersetzer
 * (tsc); ein Test vergleicht zusätzlich die Schlüssel, falls jemand den Typ
 * einmal aufweicht.
 *
 * Bewusst ohne Bibliothek: gut fünfzig kurze Texte, keine Mehrzahlformen,
 * keine nachgeladenen Dateien. Eine Bibliothek brächte mehr Programm mit, als
 * hier Worte stehen.
 */

const de = {
  ...SEITENTEXTE.de,

  // ── Kopf und Fuss ──
  menue: "Menü",
  zumInhalt: "Zum Inhalt springen",
  /** Für Screenreader hinter einem Link, der ein neues Fenster öffnet. */
  neuesFenster: "(öffnet in neuem Fenster)",
  mitgliederbereich: "Mitgliederbereich",
  benutzermenue: "Mein Konto",
  meinProfil: "Mein Profil",
  zugangsdaten: "Zugangsdaten",
  abmelden: "Abmelden",
  navigation: "Navigation",
  alleRechte: "Alle Rechte vorbehalten.",
  startseite: "Startseite",
  impressum: "Impressum",
  datenschutz: "Datenschutz",

  // ── Sprachwahl ──
  sprachwahl: "Sprache wählen",
  /** Steht über einer Seite, die es in der gewählten Sprache nicht gibt. */
  nurAufDeutsch: "Diese Seite gibt es bisher nur auf Deutsch.",

  // ── Fehlerseite ──
  zurStartseite: "Zur Startseite",

  // ── Kontaktformular ──
  /** Steht über einem Formular, dessen Pflichtfelder ein Sternchen tragen. */
  pflichtHinweis: "Mit * markierte Felder müssen ausgefüllt werden.",
  name: "Name",
  deinName: "Dein Name",
  email: "E-Mail",
  emailBeispiel: "deine@email.de",
  nachricht: "Nachricht",
  deineNachricht: "Deine Nachricht an uns …",
  rechenaufgabe: "Was ist {a} + {b}?",
  captchaFalsch: "Captcha falsch",
  captchaHinweis: "Bitte löse die Rechenaufgabe.",
  alleFelder: "Bitte alle Felder ausfüllen",
  fehler: "Fehler",
  nichtGesendet: "Nachricht konnte nicht gesendet werden.",
  gesendetTitel: "Nachricht gesendet!",
  gesendetText: "Vielen Dank für deine Nachricht. Wir melden uns so schnell wie möglich bei dir.",
  wirdGesendet: "Wird gesendet …",
  nachrichtSenden: "Nachricht senden",
  /** Werkzeugleiste des Nachrichtenfelds im Kontaktformular. */
  editor: {
    fett: "Fett", kursiv: "Kursiv", aufzaehlung: "Aufzählung", link: "Link",
    rueckgaengig: "Rückgängig", wiederherstellen: "Wiederherstellen",
    adresse: "Adresse des Links", uebernehmen: "Übernehmen", linkEntfernen: "Link entfernen", abbrechen: "Abbrechen",
  },

  // ── Anfrage von Veranstaltern ──
  organisation: "Organisation / Institution",
  artDerVeranstaltung: "Art der Veranstaltung",
  datumZeitraum: "Datum / Zeitraum",
  ortDerVeranstaltung: "Ort der Veranstaltung",
  besucherzahl: "Erwartete Besucherzahl",
  zeitOderThema: "Gewünschte Zeit oder Thema",
  weitereInformationen: "Nachricht / Weitere Informationen",
  bitteWaehlen: "Bitte wählen",
  pflichtfelder: "Bitte alle Pflichtfelder ausfüllen.",
  fehlerBeimSenden: "Fehler beim Senden.",
  anfrageGesendet: "Anfrage gesendet!",
  wirMeldenUns: "Wir melden uns bei Ihnen.",
  anfrageSenden: "Anfrage senden",
  weitereAnfrage: "Weitere Anfrage stellen",
  /**
   * Die festen Antworten in den Auswahllisten. Gespeichert und gemailt wird
   * die deutsche – die Anfrage liest der Vorstand –, gezeigt die übersetzte.
   */
  auswahl: {
    "bis 100": "bis 100",
    "100–500": "100–500",
    "500–1000": "500–1.000",
    "über 1000": "über 1.000",
    Mehrere: "Mehrere",
    Offen: "Offen",
  },

  // ── Bausteine mit festen Worten ──
  quellenTitel: "Unsere Quellen",
  quellenEinleitung: "Unsere Darstellung stützt sich auf eine Vielzahl von Quellen: archäologische Funde, zeitgenössische Abbildungen und wissenschaftliche Literatur. Eine Auswahl:",
  quellenLeer: "Quellen werden in Kürze ergänzt.",
  quellenAbschluss: "Diese Liste wird laufend ergänzt. Bei Fragen zu einzelnen Quellen stehen wir gerne zur Verfügung.",
  bildnachweise: "Bildnachweise",
  besucherTitel: "Was Besucher bei uns erleben können",
  besucherDazu: "Dazu gehören unter anderem:",
  besucherLeer: "Inhalte werden in Kürze ergänzt.",
  galerieLeer: "Weitere Bilder folgen in Kürze.",
  schliessen: "Schließen",
  vorherigesBild: "Vorheriges Bild",
  naechstesBild: "Nächstes Bild",
  uhrzeit: "{zeit} Uhr",
  /** Beschriftung und Wert in einer Zeile – im Französischen steht vor dem Doppelpunkt ein Leerzeichen. */
  beschriftet: "{name}: {wert}",

  // ── Pflichtangaben (Impressum, Datenschutz) ──
  // Nur die Beschriftungen. Was dahinter steht – Name, Anschrift, Register –
  // sind Angaben und bleiben, wie sie eingetragen sind.
  angabenDdg: "Angaben gemäß § 5 DDG",
  vereinsregister: "Vereinsregister",
  registergericht: "Registergericht",
  registernummer: "Registernummer",
  vertretenDurch: "Vertreten durch",
  kontakt: "Kontakt",
  telefon: "Telefon",
  ustId: "Umsatzsteuer-Identifikationsnummer",
  verantwortlicheStelle: "Verantwortliche Stelle im Sinne der DSGVO",
  datenschutzbeauftragter: "Datenschutzbeauftragter",
  hosting: "Hosting",
  /**
   * Lizenzangaben, wie sie in Bildnachweisen auf Deutsch stehen. Was hier
   * nicht steht – „CC BY-SA 4.0“, ein Name –, bleibt, wie es ist.
   */
  lizenzen: {
    gemeinfrei: "gemeinfrei",
    "public domain": "gemeinfrei",
    "eigenes werk": "eigenes Werk",
    "eigene aufnahme": "eigene Aufnahme",
    "alle rechte vorbehalten": "alle Rechte vorbehalten",
    "mit freundlicher genehmigung": "mit freundlicher Genehmigung",
    privatbesitz: "Privatbesitz",
    privat: "privat",
    lizenzfrei: "lizenzfrei",
  },
};

export type Texte = typeof de;

const en: Texte = {
  ...SEITENTEXTE.en,

  menue: "Menu",
  zumInhalt: "Skip to content",
  neuesFenster: "(opens in a new window)",
  mitgliederbereich: "Members’ area",
  benutzermenue: "My account",
  meinProfil: "My profile",
  zugangsdaten: "Login details",
  abmelden: "Sign out",
  navigation: "Navigation",
  alleRechte: "All rights reserved.",
  startseite: "Home",
  impressum: "Legal notice",
  datenschutz: "Privacy policy",

  sprachwahl: "Choose language",
  nurAufDeutsch: "This page is only available in German so far.",

  zurStartseite: "Back to the home page",

  pflichtHinweis: "Fields marked * are required.",
  name: "Name",
  deinName: "Your name",
  email: "Email",
  emailBeispiel: "you@example.com",
  nachricht: "Message",
  deineNachricht: "Your message to us …",
  rechenaufgabe: "What is {a} + {b}?",
  captchaFalsch: "Wrong answer",
  captchaHinweis: "Please solve the sum.",
  alleFelder: "Please fill in all fields",
  fehler: "Error",
  nichtGesendet: "Your message could not be sent.",
  gesendetTitel: "Message sent!",
  gesendetText: "Thank you for your message. We will get back to you as soon as possible.",
  wirdGesendet: "Sending …",
  nachrichtSenden: "Send message",
  editor: {
    fett: "Bold", kursiv: "Italic", aufzaehlung: "Bulleted list", link: "Link",
    rueckgaengig: "Undo", wiederherstellen: "Redo",
    adresse: "Link address", uebernehmen: "Apply", linkEntfernen: "Remove link", abbrechen: "Cancel",
  },

  organisation: "Organisation / institution",
  artDerVeranstaltung: "Type of event",
  datumZeitraum: "Date / period",
  ortDerVeranstaltung: "Venue",
  besucherzahl: "Expected number of visitors",
  zeitOderThema: "Period or topic you are interested in",
  weitereInformationen: "Message / further information",
  bitteWaehlen: "Please choose",
  pflichtfelder: "Please fill in all required fields.",
  fehlerBeimSenden: "Your enquiry could not be sent.",
  anfrageGesendet: "Enquiry sent!",
  wirMeldenUns: "We will get back to you.",
  anfrageSenden: "Send enquiry",
  weitereAnfrage: "Send another enquiry",
  auswahl: {
    "bis 100": "up to 100",
    "100–500": "100–500",
    "500–1000": "500–1,000",
    "über 1000": "more than 1,000",
    Mehrere: "Several",
    Offen: "Open",
  },

  quellenTitel: "Our sources",
  quellenEinleitung: "Our portrayal is based on a wide range of sources: archaeological finds, contemporary illustrations and scholarly literature. A selection:",
  quellenLeer: "Sources will be added shortly.",
  quellenAbschluss: "This list is updated continuously. If you have questions about individual sources, we are happy to help.",
  bildnachweise: "Image credits",
  besucherTitel: "What visitors can experience with us",
  besucherDazu: "This includes, among other things:",
  besucherLeer: "Content will be added shortly.",
  galerieLeer: "More pictures will follow soon.",
  schliessen: "Close",
  vorherigesBild: "Previous picture",
  naechstesBild: "Next picture",
  uhrzeit: "{zeit}",
  beschriftet: "{name}: {wert}",

  angabenDdg: "Information pursuant to Section 5 DDG (German Digital Services Act)",
  vereinsregister: "Register of associations",
  registergericht: "Register court",
  registernummer: "Registration number",
  vertretenDurch: "Represented by",
  kontakt: "Contact",
  telefon: "Phone",
  ustId: "VAT identification number",
  verantwortlicheStelle: "Controller within the meaning of the GDPR",
  datenschutzbeauftragter: "Data protection officer",
  hosting: "Hosting",
  lizenzen: {
    gemeinfrei: "public domain",
    "public domain": "public domain",
    "eigenes werk": "own work",
    "eigene aufnahme": "own photograph",
    "alle rechte vorbehalten": "all rights reserved",
    "mit freundlicher genehmigung": "with kind permission",
    privatbesitz: "private collection",
    privat: "private",
    lizenzfrei: "royalty-free",
  },
};

const fr: Texte = {
  ...SEITENTEXTE.fr,

  menue: "Menu",
  zumInhalt: "Aller au contenu",
  neuesFenster: "(s’ouvre dans une nouvelle fenêtre)",
  mitgliederbereich: "Espace membres",
  benutzermenue: "Mon compte",
  meinProfil: "Mon profil",
  zugangsdaten: "Identifiants",
  abmelden: "Se déconnecter",
  navigation: "Navigation",
  alleRechte: "Tous droits réservés.",
  startseite: "Accueil",
  impressum: "Mentions légales",
  datenschutz: "Protection des données",

  sprachwahl: "Choisir la langue",
  nurAufDeutsch: "Cette page n’existe pour l’instant qu’en allemand.",

  zurStartseite: "Retour à l’accueil",

  pflichtHinweis: "Les champs marqués d’un * sont obligatoires.",
  name: "Nom",
  deinName: "Ton nom",
  email: "E-mail",
  emailBeispiel: "toi@exemple.fr",
  nachricht: "Message",
  deineNachricht: "Ton message …",
  rechenaufgabe: "Combien font {a} + {b} ?",
  captchaFalsch: "Réponse incorrecte",
  captchaHinweis: "Résous l’addition, s’il te plaît.",
  alleFelder: "Remplis tous les champs, s’il te plaît",
  fehler: "Erreur",
  nichtGesendet: "Ton message n’a pas pu être envoyé.",
  gesendetTitel: "Message envoyé !",
  gesendetText: "Merci pour ton message. Nous te répondrons dès que possible.",
  wirdGesendet: "Envoi en cours …",
  nachrichtSenden: "Envoyer le message",
  editor: {
    fett: "Gras", kursiv: "Italique", aufzaehlung: "Liste à puces", link: "Lien",
    rueckgaengig: "Annuler", wiederherstellen: "Rétablir",
    adresse: "Adresse du lien", uebernehmen: "Appliquer", linkEntfernen: "Supprimer le lien", abbrechen: "Annuler",
  },

  organisation: "Organisation / institution",
  artDerVeranstaltung: "Type de manifestation",
  datumZeitraum: "Date / période",
  ortDerVeranstaltung: "Lieu de la manifestation",
  besucherzahl: "Nombre de visiteurs attendu",
  zeitOderThema: "Époque ou thème souhaité",
  weitereInformationen: "Message / informations complémentaires",
  bitteWaehlen: "Veuillez choisir",
  pflichtfelder: "Veuillez remplir tous les champs obligatoires.",
  fehlerBeimSenden: "Votre demande n’a pas pu être envoyée.",
  anfrageGesendet: "Demande envoyée !",
  wirMeldenUns: "Nous vous répondrons.",
  anfrageSenden: "Envoyer la demande",
  weitereAnfrage: "Envoyer une autre demande",
  auswahl: {
    "bis 100": "jusqu’à 100",
    "100–500": "100–500",
    "500–1000": "500–1 000",
    "über 1000": "plus de 1 000",
    Mehrere: "Plusieurs",
    Offen: "Sans préférence",
  },

  quellenTitel: "Nos sources",
  quellenEinleitung: "Notre reconstitution s’appuie sur de nombreuses sources : découvertes archéologiques, illustrations d’époque et littérature scientifique. Une sélection :",
  quellenLeer: "Les sources seront ajoutées prochainement.",
  quellenAbschluss: "Cette liste est complétée en continu. Pour toute question sur une source, nous sommes à votre disposition.",
  bildnachweise: "Crédits photographiques",
  besucherTitel: "Ce que les visiteurs peuvent découvrir chez nous",
  besucherDazu: "Entre autres :",
  besucherLeer: "Le contenu sera ajouté prochainement.",
  galerieLeer: "D’autres images suivront bientôt.",
  schliessen: "Fermer",
  vorherigesBild: "Image précédente",
  naechstesBild: "Image suivante",
  uhrzeit: "{zeit}",
  beschriftet: "{name} : {wert}",

  angabenDdg: "Informations conformément à l’article 5 de la DDG (loi allemande sur les services numériques)",
  vereinsregister: "Registre des associations",
  registergericht: "Tribunal d’enregistrement",
  registernummer: "Numéro d’enregistrement",
  vertretenDurch: "Représentée par",
  kontakt: "Contact",
  telefon: "Téléphone",
  ustId: "Numéro d’identification TVA",
  verantwortlicheStelle: "Responsable du traitement au sens du RGPD",
  datenschutzbeauftragter: "Délégué à la protection des données",
  hosting: "Hébergement",
  lizenzen: {
    gemeinfrei: "domaine public",
    "public domain": "domaine public",
    "eigenes werk": "œuvre personnelle",
    "eigene aufnahme": "photographie personnelle",
    "alle rechte vorbehalten": "tous droits réservés",
    "mit freundlicher genehmigung": "avec l’aimable autorisation",
    privatbesitz: "collection particulière",
    privat: "privé",
    lizenzfrei: "libre de droits",
  },
};

export const TEXTE: Record<Sprache, Texte> = { de, en, fr };

/** Setzt `{name}` in einem Text ein. */
export function mitWerten(text: string, werte: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (ganz, name: string) => (name in werte ? String(werte[name]) : ganz));
}

/**
 * Eine Lizenzangabe in der Sprache der Seite – wenn es eine der gängigen
 * deutschen Angaben ist („gemeinfrei“). Alles andere bleibt unverändert:
 * Kennungen wie „CC BY-SA 4.0“ und Namen übersetzt man nicht.
 */
export function lizenzwort(lizenz: string, t: Texte): string {
  const bekannt: Record<string, string> = t.lizenzen;
  return bekannt[lizenz.trim().toLowerCase()] ?? lizenz;
}
