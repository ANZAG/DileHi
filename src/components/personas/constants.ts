export const MAX_PERSONA_IMAGES = 3;

export interface MemberPersona {
  id: string;
  user_id: string;
  period: string;
  portrayal: string;
  expertise: string;
  /** Darf der Name der Person oeffentlich dazu stehen? */
  show_name?: boolean;
  images: string[];
  sort_order: number;
}
