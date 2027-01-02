import { useAuth } from "@/hooks/useAuth";
import { useBranding } from "@/hooks/useBranding";
import { VORSCHAU_GEWUENSCHT } from "@/lib/websiteVorschau";

/**
 * Welche Gestaltung der öffentlichen Website gilt.
 *
 * @returns `neu`: die neue Website zeigen. `vorschau`: Nur diese Person sieht
 *          sie, für Besucher gilt noch die bisherige.
 */
export function useWebsiteGestaltung(): { neu: boolean; vorschau: boolean } {
  const online = useBranding().website_design === "neu";
  const { hasPermission } = useAuth();
  const darf = hasPermission("site.content_edit") || hasPermission("site.layout_edit");
  const vorschau = VORSCHAU_GEWUENSCHT && darf && !online;
  return { neu: online || vorschau, vorschau };
}
