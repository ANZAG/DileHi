import { useSearchParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { SEITE } from "@/lib/layout";
import { Seitenkopf } from "@/neu/components/intern/Seitenkopf";
import Kasse from "@/neu/components/kasse/Kasse";
import { MeinBeitrag } from "@/neu/components/kasse/MeinBeitrag";

/** Der eigene Beitrag; mit `?kasse` die Zahlungen aller für jemanden, der die Kasse führt. */
export default function Contributions() {
  const { hasPermission } = useAuth();
  const [params] = useSearchParams();
  const fuehrtKasse = params.has("kasse") && hasPermission("contributions.manage");
  return (
    <div className={SEITE}>
      <Seitenkopf titel={fuehrtKasse ? "Kasse" : "Mein Beitrag"} />
      {fuehrtKasse ? <Kasse /> : <MeinBeitrag />}
    </div>
  );
}
