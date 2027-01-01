import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import type { Thema } from "@/lib/bibliothek";
import { kurztitelAller } from "@/neu/hooks/useBuch";

/**
 * Eine Überblicksseite und ihre Unterseiten als Reiter oben auf jeder dieser
 * Seiten, damit man von einer zur nächsten kommt, ohne ans Ende zu rollen.
 */
export function Seitengruppe({ ueberblick, unterseiten, offen }: { ueberblick: Thema; unterseiten: Thema[]; offen: string }) {
  const reihe = useRef<HTMLElement>(null);

  useEffect(() => {
    const gewaehlt = reihe.current?.querySelector<HTMLElement>("[aria-current]");
    if (reihe.current && gewaehlt) reihe.current.scrollLeft = gewaehlt.offsetLeft - (reihe.current.clientWidth - gewaehlt.offsetWidth) / 2;
  }, [offen, unterseiten.length]);

  if (!unterseiten.length) return null;
  const kurz = kurztitelAller(unterseiten.map((t) => t.title));
  const reiter = [{ id: ueberblick.id, name: "Überblick" }, ...unterseiten.map((t, i) => ({ id: t.id, name: kurz[i] }))];
  return (
    <nav ref={reihe} aria-label={ueberblick.title} className="seitengruppe">
      {reiter.map((r) => (
        <Link key={r.id} to={`/intern/bibliothek/thema/${r.id}`} aria-current={r.id === offen ? "page" : undefined}>{r.name}</Link>
      ))}
    </nav>
  );
}

/** Die Unterseiten am Ende ihrer Überblicksseite, jede mit einem Satz dazu, was dort steht. */
export function Unterseiten({ themen }: { themen: Thema[] }) {
  if (!themen.length) return null;
  return (
    <section>
      <h2>Unterseiten</h2>
      <ul className="unterseiten">
        {themen.map((t) => (
          <li key={t.id}><Link to={`/intern/bibliothek/thema/${t.id}`}><b>{t.title}</b>{t.summary && <span>{t.summary}</span>}</Link></li>
        ))}
      </ul>
    </section>
  );
}
