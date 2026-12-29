export type SuperArtStats = { wins?: number; losses?: number };
export type CharacterStats = {
  picks: number;
  superChoice?: SuperArtStats[] | Record<string, SuperArtStats>;
};

export const SUPER_ART_SLOTS = [0, 1, 2] as const;

// In-game Super Art colors, the same in every theme.
export const SUPER_ART_COLORS = ["#ECC94B", "#ED8936", "#4299E1"] as const;

export function normalizeSuperChoices(choice?: CharacterStats["superChoice"]): SuperArtStats[] {
  if (!choice) return [];
  if (Array.isArray(choice)) return choice;
  const result: SuperArtStats[] = [];
  for (const [key, stats] of Object.entries(choice)) {
    const slot = parseInt(key, 10);
    if (slot >= 0 && slot <= 2) result[slot] = stats;
  }
  return result;
}
