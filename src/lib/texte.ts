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

/**
 * Legende und Beschreibung der Lagekarte zu einem Zeitpunkt. Was es zu einem
 * Zeitpunkt nicht gibt – geteilter Besitz, ein umgebendes Reich, eine eigene
 * Quelle –, fehlt, damit Legende und Quellenzeile es weglassen.
 */
type KartenTexte = {
  nassau: string;
  geteilt?: string;
  rahmen?: string;
  uebersicht: string;
  ausschnitt: string;
  quelle?: string;
};

/** Prüft die Karten-Texte auf Tippfehler in den Schlüsseln und gibt sie mit dem offenen Typ zurück. */
const kartenTexte = (texte: KartenTexte): KartenTexte => texte;

const de = {
  ...SEITENTEXTE.de,

  // ── Kopf und Fuss ──
  menue: "Menü",
  zumInhalt: "Zum Inhalt springen",
  /** Für Screenreader hinter einem Link, der ein neues Fenster öffnet. */
  neuesFenster: "(öffnet in neuem Fenster)",
  mitgliederbereich: "Mitgliederbereich",
  intern: "Intern",
  fusszeile: "Fußzeile",
  benutzermenue: "Mein Konto",
  meinProfil: "Mein Profil",
  meinBeitrag: "Mein Beitrag",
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

  // ── Neue Website ──
  weiterlesen: "Weiterlesen",
  weniger: "Weniger",
  zumAnfang: "Zum Anfang der Seite",
  direktZumKapitel: "Direkt zum Kapitel",
  kapitel: "Kapitel {nr}:",
  galerieHinweis: "Galerie, seitlich scrollen",
  ausruestungHinweis: "Ausrüstung, seitlich scrollen",
  grossZeigen: "Groß zeigen: {titel}",
  zurueck: "Zurück",
  weiter: "Weiter",
  ueberspringen: "Überspringen",
  vorigeStation: "Vorige Station",
  zeitWaehlen: "Zeit wählen",
  legende: "Legende",
  heute: "heute",
  fussAnfrageTitel: "Sie planen eine Veranstaltung mit Bildungsanspruch?",
  fussAnfrageKnopf: "Veranstaltung anfragen",
  fussMitmachenTitel: "Du möchtest selbst mitmachen?",
  fussMitmachenText: "Hier steht, wie wir arbeiten und wie du dazukommst.",
  fussMitmachenKnopf: "Mitmachen",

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
  /** Unter dem Kontaktformular; {link} wird zum Link auf die Datenschutzerklärung. */
  datenschutzKontakt: "Wir nutzen deine Angaben nur, um dir zu antworten. Mehr dazu in der {link}.",
  /** Unter der Veranstalteranfrage, in der Anrede „Sie“. */
  datenschutzAnfrage: "Wir nutzen Ihre Angaben nur, um Ihre Anfrage zu beantworten. Mehr dazu in der {link}.",
  datenschutzerklaerung: "Datenschutzerklärung",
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
  quellenFragen: "Bei Fragen zu einzelnen Quellen stehen wir gerne zur Verfügung.",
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

  /** Verweis unter einem Bild im Zeitstrahl auf die Seite der Darstellung. */
  zurDarstellung: "Zur Darstellung",
  /** Vor dem Gastgeber eines früheren Auftritts. */
  auftrittGastgeber: "auf Einladung von {name}",
  /**
   * Lagekarte im Zeitstrahl der Startseite: Legende, Beschreibung für
   * Screenreader und Quellen je Zeitpunkt. Leere Werte erscheinen nicht.
   */
  lagekarte: {
    hessenHeute: "Hessen heute",
    quellen: "Kartendaten: HistoGIS (ÖAW, CC BY 4.0), Natural Earth, © OpenStreetMap-Mitwirkende (ODbL).",
    orte: {
      burgNassau: "Burg Nassau", goellheim: "Göllheim 1298",
      frankfurt: "Frankfurt", koblenz: "Koblenz", kassel: "Kassel",
    },
    "1300": kartenTexte({
      nassau: "Walramische Linie",
      geteilt: "Gemeinsam mit der ottonischen Linie",
      rahmen: "Heiliges Römisches Reich",
      uebersicht: "Karte Mitteleuropas um 1300: das Heilige Römische Reich, darin der Besitz der Grafen von Nassau.",
      ausschnitt: "Ausschnitt um Rhein, Main und Lahn um 1300: walramischer Besitz um Weilburg und um Idstein und Wiesbaden, gemeinsamer Besitz beider Linien um Burg Nassau und auf dem Einrich.",
      quelle: "Besitz um 1300 vereinfacht nach Geschichtlicher Atlas von Hessen, Karte 15a (HIL, CC BY-SA 4.0); Reichsgrenze um 1250 nach Droysens Handatlas, vektorisiert von Alphathon (Wikimedia Commons, CC BY-SA 4.0). Kartenebene 1300 unter CC BY-SA 4.0.",
    }),
    "1815": kartenTexte({
      nassau: "Herzogtum Nassau",
      uebersicht: "Karte Mitteleuropas nach 1815 mit den Staaten des Deutschen Bundes, darin das Herzogtum Nassau.",
      ausschnitt: "Ausschnitt um Rhein, Main und Lahn mit dem Gebiet des Herzogtums Nassau 1816 bis 1866.",
    }),
    "1916": kartenTexte({
      nassau: "Provinz Hessen-Nassau",
      rahmen: "Deutsches Reich",
      uebersicht: "Karte Mitteleuropas 1914 mit dem Deutschen Reich, darin die preußische Provinz Hessen-Nassau.",
      ausschnitt: "Ausschnitt um Rhein, Main und Lahn mit dem Gebiet der Provinz Hessen-Nassau.",
    }),
  },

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
  intern: "Members only",
  fusszeile: "Footer",
  benutzermenue: "My account",
  meinProfil: "My profile",
  meinBeitrag: "My membership fee",
  zugangsdaten: "Login details",
  abmelden: "Sign out",
  navigation: "Navigation",
  alleRechte: "All rights reserved.",
  startseite: "Home",
  impressum: "Legal notice",
  datenschutz: "Privacy policy",

  sprachwahl: "Choose language",
  nurAufDeutsch: "This page is only available in German so far.",

  weiterlesen: "Read more",
  weniger: "Show less",
  zumAnfang: "Back to top",
  direktZumKapitel: "Jump to chapter",
  kapitel: "Chapter {nr}:",
  galerieHinweis: "Gallery, scroll sideways",
  ausruestungHinweis: "Equipment, scroll sideways",
  grossZeigen: "Enlarge: {titel}",
  zurueck: "Back",
  weiter: "Next",
  ueberspringen: "Skip",
  vorigeStation: "Previous stop",
  zeitWaehlen: "Choose a period",
  legende: "Key",
  heute: "today",
  fussAnfrageTitel: "Are you planning an event with an educational focus?",
  fussAnfrageKnopf: "Send an enquiry",
  fussMitmachenTitel: "Would you like to take part yourself?",
  fussMitmachenText: "Read how we work and how to join us.",
  fussMitmachenKnopf: "Join us",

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
  datenschutzKontakt: "We only use your details to reply to you. More in our {link}.",
  datenschutzAnfrage: "We only use your details to answer your enquiry. More in our {link}.",
  datenschutzerklaerung: "privacy policy",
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
  quellenFragen: "If you have questions about individual sources, we are happy to help.",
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

  zurDarstellung: "About this portrayal",
  auftrittGastgeber: "hosted by {name}",
  lagekarte: {
    hessenHeute: "Hesse today",
    quellen: "Map data: HistoGIS (ÖAW, CC BY 4.0), Natural Earth, © OpenStreetMap contributors (ODbL).",
    orte: {
      burgNassau: "Nassau Castle", goellheim: "Göllheim 1298",
      frankfurt: "Frankfurt", koblenz: "Koblenz", kassel: "Kassel",
    },
    "1300": {
      nassau: "Walramian line",
      geteilt: "Shared with the Ottonian line",
      rahmen: "Holy Roman Empire",
      uebersicht: "Map of Central Europe around 1300: the Holy Roman Empire, with the lands of the Counts of Nassau.",
      ausschnitt: "The area around the Rhine, Main and Lahn around 1300: Walramian lands around Weilburg and around Idstein and Wiesbaden, lands held jointly by both lines around Nassau Castle and on the Einrich.",
      quelle: "Lands around 1300 simplified after Geschichtlicher Atlas von Hessen, map 15a (HIL, CC BY-SA 4.0); imperial border around 1250 after Droysen’s Handatlas, vectorised by Alphathon (Wikimedia Commons, CC BY-SA 4.0). Map layer 1300 licensed under CC BY-SA 4.0.",
    },
    "1815": {
      nassau: "Duchy of Nassau",
      uebersicht: "Map of Central Europe after 1815 with the states of the German Confederation, including the Duchy of Nassau.",
      ausschnitt: "The area around the Rhine, Main and Lahn with the territory of the Duchy of Nassau from 1816 to 1866.",
    },
    "1916": {
      nassau: "Province of Hesse-Nassau",
      rahmen: "German Empire",
      uebersicht: "Map of Central Europe in 1914 with the German Empire, including the Prussian Province of Hesse-Nassau.",
      ausschnitt: "The area around the Rhine, Main and Lahn with the territory of the Province of Hesse-Nassau.",
    },
  },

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
  intern: "Interne",
  fusszeile: "Pied de page",
  benutzermenue: "Mon compte",
  meinProfil: "Mon profil",
  meinBeitrag: "Ma cotisation",
  zugangsdaten: "Identifiants",
  abmelden: "Se déconnecter",
  navigation: "Navigation",
  alleRechte: "Tous droits réservés.",
  startseite: "Accueil",
  impressum: "Mentions légales",
  datenschutz: "Protection des données",

  sprachwahl: "Choisir la langue",
  nurAufDeutsch: "Cette page n’existe pour l’instant qu’en allemand.",

  weiterlesen: "Lire la suite",
  weniger: "Réduire",
  zumAnfang: "Haut de la page",
  direktZumKapitel: "Aller au chapitre",
  kapitel: "Chapitre {nr} :",
  galerieHinweis: "Galerie, à faire défiler latéralement",
  ausruestungHinweis: "Équipement, à faire défiler latéralement",
  grossZeigen: "Agrandir : {titel}",
  zurueck: "Retour",
  weiter: "Suivant",
  ueberspringen: "Passer",
  vorigeStation: "Étape précédente",
  zeitWaehlen: "Choisir une époque",
  legende: "Légende",
  heute: "aujourd’hui",
  fussAnfrageTitel: "Vous préparez une manifestation à vocation pédagogique ?",
  fussAnfrageKnopf: "Envoyer une demande",
  fussMitmachenTitel: "Tu aimerais participer toi-même ?",
  fussMitmachenText: "Découvre comment nous travaillons et comment nous rejoindre.",
  fussMitmachenKnopf: "Nous rejoindre",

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
  datenschutzKontakt: "Nous utilisons tes données uniquement pour te répondre. Plus d’informations dans notre {link}.",
  datenschutzAnfrage: "Nous utilisons vos données uniquement pour répondre à votre demande. Plus d’informations dans notre {link}.",
  datenschutzerklaerung: "politique de confidentialité",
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
  quellenFragen: "Pour toute question sur une source, nous sommes à votre disposition.",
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

  zurDarstellung: "Voir la reconstitution",
  auftrittGastgeber: "à l’invitation de {name}",
  lagekarte: {
    hessenHeute: "Hesse actuelle",
    quellen: "Données cartographiques : HistoGIS (ÖAW, CC BY 4.0), Natural Earth, © les contributeurs d’OpenStreetMap (ODbL).",
    orte: {
      burgNassau: "Château\nde Nassau", goellheim: "Göllheim 1298",
      frankfurt: "Francfort", koblenz: "Coblence", kassel: "Cassel",
    },
    "1300": {
      nassau: "Ligne walramienne",
      geteilt: "En commun avec la ligne ottonienne",
      rahmen: "Saint-Empire romain germanique",
      uebersicht: "Carte de l’Europe centrale vers 1300 : le Saint-Empire romain germanique, avec les possessions des comtes de Nassau.",
      ausschnitt: "La région du Rhin, du Main et de la Lahn vers 1300 : possessions walramiennes autour de Weilburg ainsi que d’Idstein et de Wiesbaden, possessions communes aux deux lignes autour du château de Nassau et sur l’Einrich.",
      quelle: "Possessions vers 1300 simplifiées d’après le Geschichtlicher Atlas von Hessen, carte 15a (HIL, CC BY-SA 4.0) ; frontière de l’Empire vers 1250 d’après l’atlas de Droysen, vectorisée par Alphathon (Wikimedia Commons, CC BY-SA 4.0). Couche cartographique 1300 sous licence CC BY-SA 4.0.",
    },
    "1815": {
      nassau: "Duché de Nassau",
      uebersicht: "Carte de l’Europe centrale après 1815 avec les États de la Confédération germanique, dont le duché de Nassau.",
      ausschnitt: "La région du Rhin, du Main et de la Lahn avec le territoire du duché de Nassau de 1816 à 1866.",
    },
    "1916": {
      nassau: "Province de Hesse-Nassau",
      rahmen: "Empire allemand",
      uebersicht: "Carte de l’Europe centrale en 1914 avec l’Empire allemand, dont la province prussienne de Hesse-Nassau.",
      ausschnitt: "La région du Rhin, du Main et de la Lahn avec le territoire de la province de Hesse-Nassau.",
    },
  },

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
