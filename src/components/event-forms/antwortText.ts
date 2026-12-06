import { format, parseISO } from "date-fns";
import { de } from "date-fns/locale";
import {
  TENT_TYPES, alsAntwort,
  type AnwesenheitsAntwort, type Antwortwert, type FormField, type HelperTask, type ZeltAntwort, type ZeltEintrag,
} from "./types";

/**
 * Eine Antwort als lesbarer Text – für die Tabelle der Auswertung und für den
 * CSV-Export.
 *
 * Stand vorher zweimal, fast gleich: einmal in EvalResponsesTable, einmal im
 * Export von EventFormEvaluation. Der Export zeigte bei Helferaufgaben die
 * internen Schlüssel statt der Namen. Jetzt eine Stelle; `art` regelt nur die
 * Form: in der Tabelle kurz, im Export mit Jahr und mit Trennern, die in
 * einer Tabellenkalkulation lesbar bleiben.
 */
export function antwortAlsText(field: FormField, value: Antwortwert, art: "tabelle" | "export" = "tabelle"): string {
  const exp = art === "export";
  const liste = exp ? "; " : ", ";
  if (field.type === "section") return "";
  if (value === null || value === undefined || value === "") return "–";
  switch (field.type) {
    case "checkbox":
      return value === true ? "Ja" : "Nein";
    case "multi_select":
      return Array.isArray(value) ? value.join(liste) : String(value);
    case "helper_tasks": {
      // Gespeichert werden stabile Schlüssel, angezeigt die Beschriftungen –
      // sonst steht da "t-9f3a..." statt "Aufbau".
      if (!Array.isArray(value) || value.length === 0) return "–";
      const tasks: HelperTask[] = Array.isArray(field.settings?.tasks) ? field.settings.tasks : [];
      return value.map((k) => tasks.find((t) => t.key === k)?.label ?? String(k)).join(liste);
    }
    case "attendance_days": {
      const a = alsAntwort<AnwesenheitsAntwort>(value);
      if (a?.all_days) return "Alle Tage";
      if (Array.isArray(a?.days) && a.days.length) {
        return a.days
          .map((d) => {
            try { return format(parseISO(d), exp ? "dd.MM.yyyy" : "dd.MM.", { locale: de }); }
            catch { return d; }
          })
          .join(liste);
      }
      return "–";
    }
    case "tent": {
      const z = alsAntwort<ZeltAntwort>(value);
      if (Array.isArray(z?.tents) && z.tents.length > 0) {
        return z.tents.map(zeltText).join(exp ? " | " : "; ");
      }
      if (z?.has_tent && z.tent_type) return zeltText(z);
      return "Kein Zelt";
    }
    default:
      return String(value);
  }
}

function zeltText(t: Partial<ZeltEintrag>): string {
  const type = TENT_TYPES.find((tt) => tt.value === t.tent_type);
  const typeLabel = type?.label || t.tent_type || "Zelt";
  const dim = type?.shape === "circle"
    ? (t.diameter ? `Ø${t.diameter}m` : "")
    : (t.length && t.width ? `${t.length}×${t.width}m` : "");
  return `${typeLabel}${dim ? " " + dim : ""}, ${t.capacity || 1} Pl.`;
}
