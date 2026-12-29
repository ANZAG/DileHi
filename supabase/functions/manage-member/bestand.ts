/** Was der Verein behält, wenn ein Mitglied gelöscht wird: Es geht auf ein anderes Mitglied über. */
export const UEBERTRAGEN: [tabelle: string, spalte: string][] = [
  ["announcements", "created_by"],
  ["announcement_replies", "created_by"],
  ["sources", "created_by"],
  ["source_folders", "created_by"],
  ["events", "created_by"],
  ["documents", "uploaded_by"],
  ["gallery_images", "created_by"],
  ["epoch_sources", "created_by"],
  ["election_groups", "created_by"],
  ["elections", "created_by"],
];

/**
 * Persönliches, das mit dem Mitglied gelöscht wird.
 *
 * Nur, was nicht schon beim Löschen des Kontos von selbst verschwindet, weil
 * die Tabelle auf Konto oder Profil verweist. Ein Test gleicht das ab.
 */
export const LOESCHEN: [tabelle: string, spalte: string][] = [
  ["event_attendees", "user_id"],
  ["votes", "voter_id"],
  ["group_members", "user_id"],
  ["membership_files", "user_id"],
  ["contributions", "user_id"],
  ["membership_applications", "created_user_id"],
  ["member_personas", "user_id"],
  ["notifications", "user_id"],
  ["push_subscriptions", "user_id"],
  ["user_tours", "user_id"],
  ["forum_drafts", "user_id"],
  ["forum_poll_votes", "user_id"],
  ["forum_reactions", "user_id"],
  ["forum_read_state", "user_id"],
  ["forum_subscriptions", "user_id"],
];
