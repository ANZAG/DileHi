import { useSyncExternalStore } from "react";
import { useHref, useLocation } from "react-router-dom";
import { Ladekreis } from "@/components/ui/ladekreis";
import { adresseImBrowser, zeigtDieselbeSeite } from "@/lib/seitenwechsel";

/**
 * Zeigt, dass ein Klick angekommen ist, solange die neue Seite noch lädt.
 *
 * Bis dahin bleibt die alte stehen; ohne Zeichen sähe das aus, als sei nichts
 * geschehen. Es erscheint erst nach einem Augenblick (CSS), damit es bei
 * schnellen Wechseln nicht aufblitzt.
 */
export default function Seitenwechsel() {
  const ort = useLocation();
  const dargestellt = useHref({ pathname: ort.pathname, search: ort.search });
  const imBrowser = useSyncExternalStore(adresseImBrowser.abonnieren, adresseImBrowser.lesen);
  if (zeigtDieselbeSeite(dargestellt, imBrowser)) return null;
  return <Ladekreis klein className="seitenwechsel" />;
}
