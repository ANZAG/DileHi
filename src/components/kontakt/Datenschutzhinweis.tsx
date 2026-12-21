import { Link } from "react-router-dom";
import { useSprache } from "@/hooks/useSprache";

/**
 * Ein Satz unter einem Formular, der sagt, wofür die Angaben dienen, und auf
 * die Datenschutzerklärung verweist – in der Sprache der Seite.
 *
 * @param text Satz mit dem Platzhalter `{link}` für das verlinkte Wort.
 */
export default function Datenschutzhinweis({ text }: { text: string }) {
  const { t, pfad } = useSprache();
  const [vorher, nachher = ""] = text.split("{link}");
  return (
    <p className="text-xs text-muted-foreground">
      {vorher}
      <Link to={pfad("/datenschutz")} className="underline underline-offset-2 hover:text-foreground">
        {t.datenschutzerklaerung}
      </Link>
      {nachher}
    </p>
  );
}
