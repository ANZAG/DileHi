import { useEffect, useId, useRef, useState } from "react";
import { useEditor, useEditorState, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Blockquote from "@tiptap/extension-blockquote";
import Placeholder from "@tiptap/extension-placeholder";
import Image from "@tiptap/extension-image";
import Mention from "@tiptap/extension-mention";
import Typography from "@tiptap/extension-typography";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import { mergeAttributes } from "@tiptap/core";
import {
  Bold, Italic, Underline, Strikethrough, List, ListOrdered, ListChecks,
  Quote, Link as LinkIcon, Undo, Redo, ImagePlus, Table as TableIcon,
  Loader2, Rows3, Columns3, Trash2, Palette,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useSprache } from "@/hooks/useSprache";
import type { Texte } from "@/lib/texte";
import { FARBPALETTE, Smileys, Textfarbe } from "./cleverExtensions";
import { createMentionSuggestion, type MentionMember } from "./mentionSuggestion";
import { signForumImages, uploadForumImage } from "./forumImages";
import "./forum-content.css";

interface Props {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  /** Name des Eingabefelds für den Screenreader; ohne Angabe der Platzhalter. */
  beschriftung?: string;
  /** Kompakte Leiste für Antworten, volle für neue Themen. */
  compact?: boolean;
  /**
   * Wie viel Werkzeug angeboten wird. „knapp“ ist für das Kontaktformular:
   * Absätze, Aufzählung, Hervorhebung – keine Tabellen, keine Aufgabenlisten.
   */
  umfang?: "voll" | "knapp";
  /** Namensliste für „@“ – ohne sie bleibt die Erwähnung einfach aus. */
  members?: MentionMember[];
  /** Von außen eingefügter Text (Zitat). `nonce` erzwingt das erneute Einfügen. */
  insert?: { html: string; nonce: number };
  /** Fügt `insert` an der Schreibmarke ein statt am Ende des Textes. */
  einfuegenAmCursor?: boolean;
}

/**
 * Blockquote, das sich merkt, von wem es stammt. Der Name ist eine Eigenschaft,
 * kein Text im Zitat – so wird er einheitlich davorgesetzt und nicht
 * versehentlich mitgelöscht.
 */
const QuoteWithSource = Blockquote.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      author: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-quote-author"),
        renderHTML: (attrs) =>
          attrs.author ? { "data-quote-author": attrs.author as string } : {},
      },
    };
  },
});

/** Bild, das sich seinen Ablageort merkt – siehe forumImages.ts. */
const ForumImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      path: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-path"),
        renderHTML: (attrs) => (attrs.path ? { "data-path": attrs.path as string } : {}),
      },
    };
  },
});

const EDITOR_CLASS =
  "forum-content prose prose-sm dark:prose-invert max-w-none min-h-[8rem] px-3 py-2.5 " +
  "focus:outline-none prose-p:my-1.5 prose-headings:font-serif prose-a:text-primary";

/**
 * Editor für Forumsbeiträge, der das Ergebnis gleich beim Schreiben zeigt –
 * Markdown-Syntax wäre für viele Mitglieder eine Hürde.
 */
export default function ForumEditor({
  value,
  onChange,
  placeholder,
  beschriftung,
  umfang = "voll",
  members,
  insert,
  einfuegenAmCursor = false,
}: Props) {
  const { user } = useAuth();
  const { t } = useSprache();
  const { toast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  /** Adresse im offenen Linkfeld; `null`, solange es zu ist. */
  const [linkEntwurf, setLinkEntwurf] = useState<string | null>(null);

  // Die Namensliste kommt asynchron, der Editor wird einmal gebaut. Über die
  // Referenz sieht die Vorschlagsliste immer den aktuellen Stand, ohne dass der
  // Editor dafür neu entstehen muss (das würde den Text verwerfen).
  const membersRef = useRef<MentionMember[]>(members ?? []);
  membersRef.current = members ?? [];

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // H1 gehört eigentlich der Seitenüberschrift; im Beitrag ist es aber
        // die Größe, nach der Leute greifen, wenn sie etwas abheben wollen.
        // Angezeigt wird es deshalb kleiner als der Thementitel.
        heading: { levels: [1, 2, 3] },
        codeBlock: false,
        horizontalRule: false,
        // Ersetzt durch QuoteWithSource.
        blockquote: false,
        link: { openOnClick: false, autolink: true, protocols: ["http", "https", "mailto"] },
      }),
      QuoteWithSource,
      Placeholder.configure({ placeholder: placeholder ?? "Schreib etwas …" }),
      TaskList,
      TaskItem.configure({ nested: false }),
      ForumImage.configure({ inline: false, allowBase64: false }),
      TableKit.configure({ table: { resizable: false } }),
      // Wirkt beim Tippen: „--“ wird Gedankenstrich, „...“ Auslassungspunkte,
      // Anführungszeichen werden typografisch; dazu Farbwörter und Smileys.
      Typography,
      Textfarbe,
      Smileys,
      Mention.configure({
        HTMLAttributes: { class: "forum-mention" },
        // data-mention-id ist die Fassung, die der Datenbank-Trigger ausliest;
        // data-id bleibt daneben stehen, damit Tiptap den Beitrag beim
        // Bearbeiten wieder einlesen kann.
        renderHTML: ({ node }) =>
          [
            "span",
            mergeAttributes(
              { class: "forum-mention", "data-type": "mention" },
              {
                "data-id": node.attrs.id,
                "data-mention-id": node.attrs.id,
                "data-label": node.attrs.label,
              }
            ),
            `@${node.attrs.label ?? node.attrs.id}`,
          ] as const,
        renderText: ({ node }) => `@${node.attrs.label ?? node.attrs.id}`,
        suggestion: createMentionSuggestion(() => membersRef.current),
      }),
    ],
    content: value,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
    // Ein bearbeitbarer Bereich ist für den Screenreader sonst bloss Text:
    // ohne Rolle, ohne Namen, ohne den Hinweis, dass Absätze möglich sind.
    editorProps: {
      attributes: {
        class: EDITOR_CLASS,
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": beschriftung ?? placeholder ?? "Text",
      },
    },
  });

  // Tiptap 3 zeichnet die Komponente nicht bei jeder Änderung neu; ohne
  // useEditorState zeigte die Werkzeugleiste den aktiven Zustand nie an.
  const state = useEditorState({
    editor,
    selector: ({ editor }) => {
      if (!editor) return null;
      return {
        bold: editor.isActive("bold"),
        italic: editor.isActive("italic"),
        underline: editor.isActive("underline"),
        strike: editor.isActive("strike"),
        bulletList: editor.isActive("bulletList"),
        orderedList: editor.isActive("orderedList"),
        taskList: editor.isActive("taskList"),
        blockquote: editor.isActive("blockquote"),
        link: editor.isActive("link"),
        inTable: editor.isActive("table"),
        farbe: (editor.getAttributes("textfarbe").farbe as string | undefined) ?? null,
        heading: editor.isActive("heading", { level: 1 })
          ? "1"
          : editor.isActive("heading", { level: 2 })
            ? "2"
            : editor.isActive("heading", { level: 3 })
              ? "3"
              : "p",
        canUndo: editor.can().undo(),
        canRedo: editor.can().redo(),
      };
    },
  });

  // Die Effekte prüfen `isDestroyed`: Tiptap baut einen Editor, der nach einer
  // Millisekunde noch nicht eingehängt ist, wieder ab, und die Effekte sehen ihn
  // bei langsamem Seitenaufbau noch. getHTML() würfe dann und risse die Seite mit.
  // Mit dem frischen Editor laufen die Effekte gleich danach noch einmal.

  // Von außen geleerter Inhalt (nach dem Absenden) muss ankommen.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (value === "" && editor.getHTML() !== "<p></p>") editor.commands.clearContent();
  }, [value, editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !insert) return;
    editor.chain().focus(einfuegenAmCursor ? undefined : "end").insertContent(insert.html).run();
    // Absichtlich nur auf den Zähler hören: derselbe Text darf zweimal
    // eingefügt werden, wenn zweimal auf „Zitieren“ geklickt wird.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insert?.nonce, editor]);

  // Bereits gespeicherte Bilder tragen eine abgelaufene Adresse. Beim
  // Bearbeiten eines älteren Beitrags werden sie hier frisch signiert.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const paths: string[] = [];
    editor.state.doc.descendants((node) => {
      const p = node.attrs?.path as string | undefined;
      if (node.type.name === "image" && p) paths.push(p);
    });
    if (paths.length === 0) return;

    let cancelled = false;
    signForumImages(paths)
      .then((map) => {
        if (cancelled || editor.isDestroyed) return;
        editor.state.doc.descendants((node, pos) => {
          const p = node.attrs?.path as string | undefined;
          if (node.type.name === "image" && p && map[p] && node.attrs.src !== map[p]) {
            // Nicht in den Verlauf: Ein „Rückgängig“ soll den eigenen Text
            // zurückholen, nicht eine technische Adressänderung.
            editor.view.dispatch(
              editor.state.tr.setNodeAttribute(pos, "src", map[p]).setMeta("addToHistory", false)
            );
          }
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [editor]);

  const knapp = umfang === "knapp";
  // Das knappe Feld steht im öffentlichen Kontaktformular, auch unter /en und /fr.
  const w = t.editor;

  if (!editor || !state) return null;

  const tool = (
    label: string,
    icon: React.ReactNode,
    action: () => void,
    active = false,
    disabled = false
  ) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={action}
      className={`h-8 w-8 rounded-md ${active ? "bg-muted text-foreground" : "text-muted-foreground"}`}
    >
      {icon}
    </Button>
  );

  const addLink = () => {
    if (linkEntwurf !== null) {
      setLinkEntwurf(null);
      return;
    }
    const previous = editor.getAttributes("link").href as string | undefined;
    setLinkEntwurf(previous ?? "https://");
  };

  const linkSetzen = (url: string) => {
    setLinkEntwurf(null);
    const chain = editor.chain().focus().extendMarkRange("link");
    if (url) chain.setLink({ href: url }).run();
    else chain.unsetLink().run();
  };

  const pickImage = async (file: File | undefined) => {
    if (!file || !user) return;
    setUploading(true);
    try {
      const { path, url } = await uploadForumImage(file, user.id);
      editor.chain().focus().setImage({ src: url, alt: file.name }).run();
      // Der Ablageort muss mit; die signierte Adresse läuft ab.
      const { state: s } = editor;
      s.doc.descendants((node, pos) => {
        if (node.type.name === "image" && node.attrs.src === url && !node.attrs.path) {
          editor.view.dispatch(editor.state.tr.setNodeAttribute(pos, "path", path));
        }
      });
      onChange(editor.getHTML());
    } catch (err) {
      toast({
        title: "Bild konnte nicht hochgeladen werden",
        description: err instanceof Error ? err.message : "Unbekannter Fehler",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const setBlock = (v: string) => {
    if (v === "p") editor.chain().focus().setParagraph().run();
    else editor.chain().focus().setHeading({ level: Number(v) as 1 | 2 | 3 }).run();
  };

  return (
    <div className="rounded-lg border bg-background focus-within:border-primary transition-colors">
      <div className="flex flex-wrap items-center gap-0.5 border-b px-1.5 py-1">
        {knapp ? (
          <>
            {tool(w.fett, <Bold size={15} />, () => editor.chain().focus().toggleBold().run(), state.bold)}
            {tool(w.kursiv, <Italic size={15} />, () => editor.chain().focus().toggleItalic().run(), state.italic)}
            {tool(w.aufzaehlung, <List size={15} />, () => editor.chain().focus().toggleBulletList().run(), state.bulletList)}
            {tool(w.link, <LinkIcon size={15} />, addLink, state.link)}
            <span className="ml-auto flex gap-0.5">
              {tool(w.rueckgaengig, <Undo size={15} />, () => editor.chain().focus().undo().run(), false, !state.canUndo)}
              {tool(w.wiederherstellen, <Redo size={15} />, () => editor.chain().focus().redo().run(), false, !state.canRedo)}
            </span>
          </>
        ) : (
        <>
        {/* Die Beschriftung nennt die Größe statt „H1“, weil kaum jemand
            außerhalb der Technik weiß, was H1 bedeutet. */}
        <select
          aria-label="Schriftgröße"
          value={state.heading}
          onChange={(e) => setBlock(e.target.value)}
          className="h-8 rounded-md border-0 bg-transparent px-1.5 text-sm text-muted-foreground
            focus:outline-none focus:ring-1 focus:ring-ring cursor-pointer"
        >
          <option value="p">Normal</option>
          <option value="1">Überschrift groß</option>
          <option value="2">Überschrift mittel</option>
          <option value="3">Überschrift klein</option>
        </select>

        {tool("Fett", <Bold size={15} />, () => editor.chain().focus().toggleBold().run(), state.bold)}
        {tool("Kursiv", <Italic size={15} />, () => editor.chain().focus().toggleItalic().run(), state.italic)}
        {tool("Unterstrichen", <Underline size={15} />, () => editor.chain().focus().toggleUnderline().run(), state.underline)}
        {tool("Durchgestrichen", <Strikethrough size={15} />, () => editor.chain().focus().toggleStrike().run(), state.strike)}

        <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />

        {tool("Aufzählung", <List size={15} />, () => editor.chain().focus().toggleBulletList().run(), state.bulletList)}
        {tool("Nummerierung", <ListOrdered size={15} />, () => editor.chain().focus().toggleOrderedList().run(), state.orderedList)}
        {tool("Aufgabenliste", <ListChecks size={15} />, () => editor.chain().focus().toggleTaskList().run(), state.taskList)}
        {tool("Zitat", <Quote size={15} />, () => editor.chain().focus().toggleBlockquote().run(), state.blockquote)}

        <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />

        {tool("Link", <LinkIcon size={15} />, addLink, state.link)}
        {tool(
          "Bild einfügen",
          uploading ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />,
          () => fileInput.current?.click(),
          false,
          uploading || !user
        )}
        {tool("Tabelle einfügen", <TableIcon size={15} />, () =>
          editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
        )}

        {/* Farbe für beliebigen Text – die Automatik beim Tippen erwischt nur
            Farbwörter. */}
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Textfarbe"
              title="Textfarbe"
              className={`h-8 w-8 rounded-md ${state.farbe ? "bg-muted text-foreground" : "text-muted-foreground"}`}
            >
              <Palette size={15} />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-2" align="start">
            <div className="grid grid-cols-7 gap-1">
              {FARBPALETTE.map((f) => (
                <button
                  key={f.wert}
                  type="button"
                  aria-label={f.name}
                  title={f.name}
                  onClick={() => editor.chain().focus().setTextfarbe(f.wert).run()}
                  className={`h-7 w-7 rounded-md border flex items-center justify-center text-base font-bold
                    hover:bg-muted forum-content ${state.farbe === f.wert ? "ring-2 ring-ring" : ""}`}
                >
                  {/* Das A trägt die Farbe selbst – so ist die Vorschau
                      dieselbe Darstellung wie später im Beitrag. */}
                  <span data-farbe={f.wert}>A</span>
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-2 w-full text-xs text-muted-foreground"
              onClick={() => editor.chain().focus().unsetTextfarbe().run()}
            >
              Farbe entfernen
            </Button>
          </PopoverContent>
        </Popover>

        <span className="ml-auto flex gap-0.5">
          {tool("Rückgängig", <Undo size={15} />, () => editor.chain().focus().undo().run(), false, !state.canUndo)}
          {tool("Wiederherstellen", <Redo size={15} />, () => editor.chain().focus().redo().run(), false, !state.canRedo)}
        </span>
        </>
        )}
      </div>

      {linkEntwurf !== null && (
        <LinkLeiste
          w={w}
          adresse={linkEntwurf}
          setAdresse={setLinkEntwurf}
          hatLink={state.link}
          onUebernehmen={() => linkSetzen(linkEntwurf.trim())}
          onEntfernen={() => linkSetzen("")}
          onAbbrechen={() => {
            setLinkEntwurf(null);
            editor.commands.focus();
          }}
        />
      )}

      {/* Nur in einer Tabelle, sonst stünden sieben selten gebrauchte Knöpfe
          herum. */}
      {!knapp && state.inTable && (
        <div className="flex flex-wrap items-center gap-1 border-b bg-muted/30 px-1.5 py-1">
          <span className="text-xs text-muted-foreground px-1">Tabelle:</span>
          {tool("Zeile darunter", <Rows3 size={15} />, () => editor.chain().focus().addRowAfter().run())}
          {tool("Spalte rechts", <Columns3 size={15} />, () => editor.chain().focus().addColumnAfter().run())}
          <Button
            type="button" variant="ghost" size="sm"
            className="h-8 text-xs text-muted-foreground"
            onClick={() => editor.chain().focus().deleteRow().run()}
          >
            Zeile weg
          </Button>
          <Button
            type="button" variant="ghost" size="sm"
            className="h-8 text-xs text-muted-foreground"
            onClick={() => editor.chain().focus().deleteColumn().run()}
          >
            Spalte weg
          </Button>
          {tool("Tabelle entfernen", <Trash2 size={15} />, () => editor.chain().focus().deleteTable().run())}
        </div>
      )}

      {/* Ausgelöst wird es über „Bild einfügen“. Per Tab erreichbar stünde
          hier ein unsichtbares, unbeschriftetes Feld – im Kontaktformular,
          das gar keine Bilder kennt, sogar ohne den Knopf dazu. */}
      {!knapp && <input
        ref={fileInput}
        type="file"
        tabIndex={-1}
        aria-hidden="true"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        className="sr-only"
        onChange={(e) => {
          void pickImage(e.target.files?.[0]);
          // Zurücksetzen, sonst löst dieselbe Datei kein zweites Mal aus.
          e.target.value = "";
        }}
      />}

      <div className="overflow-x-auto">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

/**
 * Feld für die Adresse eines Links unter der Werkzeugleiste. Enter übernimmt,
 * Escape schließt und setzt den Cursor zurück in den Text.
 */
function LinkLeiste({ w, adresse, setAdresse, hatLink, onUebernehmen, onEntfernen, onAbbrechen }: {
  w: Texte["editor"];
  adresse: string;
  setAdresse: (adresse: string) => void;
  /** Steht der Cursor schon in einem Link, lässt er sich auch entfernen. */
  hatLink: boolean;
  onUebernehmen: () => void;
  onEntfernen: () => void;
  onAbbrechen: () => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-2 py-1.5">
      <label htmlFor={id} className="text-xs text-muted-foreground">{w.adresse}</label>
      <Input
        id={id}
        type="url"
        value={adresse}
        autoFocus
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setAdresse(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onUebernehmen();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            onAbbrechen();
          }
        }}
        className="h-8 min-w-[12rem] flex-1 text-sm"
      />
      <Button type="button" size="sm" className="h-8" disabled={!adresse.trim()} onClick={onUebernehmen}>
        {w.uebernehmen}
      </Button>
      {hatLink && (
        <Button type="button" variant="ghost" size="sm" className="h-8" onClick={onEntfernen}>
          {w.linkEntfernen}
        </Button>
      )}
      <Button type="button" variant="ghost" size="sm" className="h-8" onClick={onAbbrechen}>
        {w.abbrechen}
      </Button>
    </div>
  );
}
