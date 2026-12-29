/**
 * Öffnet eine Datenbank im Browser (IndexedDB) für Dateien und Werte, die nur
 * auf diesem Gerät liegen sollen und für die `merker` zu klein ist.
 *
 * @param version   Erhöhen, sobald eine Ablage dazukommt.
 * @param vollesGeraet Was zu tun ist, wenn der Speicher voll ist – steht so in der Fehlermeldung.
 */
export function geraetespeicher<Ablage extends string>(
  name: string, version: number, ablagen: readonly Ablage[], vollesGeraet: string,
) {
  let offen: Promise<IDBDatabase> | null = null;

  const oeffnen = (): Promise<IDBDatabase> => {
    offen ??= new Promise((ok, fehler) => {
      const anfrage = indexedDB.open(name, version);
      anfrage.onupgradeneeded = () => {
        for (const a of ablagen) {
          if (!anfrage.result.objectStoreNames.contains(a)) anfrage.result.createObjectStore(a);
        }
      };
      anfrage.onsuccess = () => ok(anfrage.result);
      anfrage.onerror = () => fehler(anfrage.error ?? new Error("Der Zwischenspeicher lässt sich nicht öffnen."));
    });
    offen.catch(() => (offen = null));
    return offen;
  };

  const auftrag = async <T>(
    ablage: Ablage, modus: IDBTransactionMode, tun: (s: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> => {
    const db = await oeffnen();
    return new Promise((ok, fehler) => {
      const t = db.transaction(ablage, modus);
      const r = tun(t.objectStore(ablage));
      const gescheitert = () => fehler(t.error?.name === "QuotaExceededError"
        ? new Error(`Der Speicher des Geräts ist voll. ${vollesGeraet}`)
        : t.error ?? new Error("Der Zwischenspeicher nimmt nichts an."));
      t.oncomplete = () => ok(r.result);
      t.onerror = gescheitert;
      t.onabort = gescheitert;
    });
  };

  return {
    auftrag,
    /** Lesen ohne Ausnahme: Ohne Zwischenspeicher gilt der Wert als nicht vorhanden. */
    async lesen<T>(ablage: Ablage, schluessel: string): Promise<T | undefined> {
      try {
        return (await auftrag(ablage, "readonly", (s) => s.get(schluessel))) as T | undefined;
      } catch {
        return undefined;
      }
    },
  };
}
