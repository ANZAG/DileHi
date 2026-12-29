const ERSETZUNGEN = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/**
 * Maskiert Text so, dass er in HTML als Inhalt gilt und nicht als Auszeichnung,
 * auch innerhalb eines Attributs.
 */
export const maskiereHtml = (text) => String(text ?? "").replace(/[&<>"']/g, (zeichen) => ERSETZUNGEN[zeichen]);
