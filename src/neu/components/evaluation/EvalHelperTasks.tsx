import { formatTaskWhen } from "@/neu/components/event-forms/FormFieldRenderer";
import type { HelperTask } from "@/lib/formularfelder";
import { Abschnitt, Bedarf } from "@/neu/components/anmeldung/Dashboard";

export interface HelperTaskResult extends HelperTask {
  count: number;
  names: string[];
}

const kuerzel = (name: string) => name.split(/\s+/).map((t) => t[0]).join("").slice(0, 2).toUpperCase();

/** Helferaufgaben als Plätze: besetzte tragen das Kürzel, freie sind leere Kreise. */
export default function EvalHelperTasks({ tasks }: { tasks: HelperTaskResult[] }) {
  if (tasks.length === 0) return null;
  return (
    <Abschnitt titel="Wer hilft">
      <ul className="helferplaetze">
        {tasks.map((t) => {
          const frei = Math.max(0, (t.min ?? 0) - t.count);
          return (
            <li key={t.key}>
              <p><b>{t.label}</b>{t.when && <small>{formatTaskWhen(t.when)}</small>}</p>
              {t.min != null && <Bedarf fehlt={frei} />}
              <span className="plaetze">
                {t.names.map((n) => <i key={n} title={n} aria-label={n}>{kuerzel(n)}</i>)}
                {Array.from({ length: frei }, (_, i) => <i key={i} className="frei" aria-hidden />)}
                {t.count === 0 && frei === 0 && <small>Noch niemand</small>}
              </span>
            </li>
          );
        })}
      </ul>
    </Abschnitt>
  );
}
