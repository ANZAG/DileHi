import { lazyPage } from "@/lib/nachladen";
import { NEUE_ANSICHT } from "@/lib/neueAnsicht";

const Seitenrahmen = lazyPage(() => import("./components/Seitenrahmen"));

/** Legt in der neuen Ansicht den Seitenrahmen mit der Leiste um eine Seite; sonst bleibt sie, wie sie ist. */
export const Huelle = ({ children }: { children: React.ReactNode }) =>
  NEUE_ANSICHT ? <Seitenrahmen>{children}</Seitenrahmen> : <>{children}</>;
