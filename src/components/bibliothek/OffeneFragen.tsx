import { Link } from "react-router-dom";

/** Eine offene Frage mit dem Thema, in dem sie steht. */
export interface OffeneFrage {
  frage: string;
  thema: { id: string; title: string };
}

/** „Was wir noch nicht wissen“: die offenen Fragen, jede mit dem Weg zu ihrem Thema. */
export function OffeneFragen({ fragen }: { fragen: OffeneFrage[] }) {
  if (fragen.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 font-serif text-xl font-bold">Was wir noch nicht wissen</h2>
      <ul className="divide-y border-y">
        {fragen.map(({ frage, thema }, i) => (
          <li key={i} className="py-2">
            <Link to={`/intern/bibliothek/thema/${thema.id}#offen`} className="line-clamp-2 hover:underline">
              {frage.replace(/[*_`]/g, "")}
            </Link>
            <span className="text-xs text-muted-foreground">{thema.title}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
