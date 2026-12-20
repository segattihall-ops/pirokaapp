/**
 * Imperial profile stats (Dec 20, 2026, the owner's order during his phone retest).
 *
 * Height, weight and endowment are stored, validated and displayed in imperial units only.
 * Storage is canonical imperial (migration 067): `height_in` holds total inches as an integer,
 * `weight_lb` holds pounds as an integer, `endowment_in` holds inches with one decimal.
 * Nothing member facing anywhere shows centimetres or kilograms.
 */

/** Total inches, matching the converted span of the old 120 to 230 cm range. */
export const HEIGHT_IN_MIN = 47;
export const HEIGHT_IN_MAX = 91;
/** Pounds, matching the converted span of the old 35 to 300 kg range. */
export const WEIGHT_LB_MIN = 77;
export const WEIGHT_LB_MAX = 661;
/** Endowment length in inches, one decimal place. */
export const ENDOWMENT_IN_MIN = 2;
export const ENDOWMENT_IN_MAX = 15;

export const cmToIn = (cm: number): number => Math.round(cm / 2.54);
export const kgToLb = (kg: number): number => Math.round(kg * 2.20462);

export const isValidHeightIn = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= HEIGHT_IN_MIN && v <= HEIGHT_IN_MAX;
export const isValidWeightLb = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= WEIGHT_LB_MIN && v <= WEIGHT_LB_MAX;
export const isValidEndowmentIn = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= ENDOWMENT_IN_MIN && v <= ENDOWMENT_IN_MAX;

/** Endowment is kept at one decimal place, the precision the numeric column stores. */
export const normalizeEndowmentIn = (v: number): number => Math.round(v * 10) / 10;

/** Split total inches into the feet and inches pair the editor shows. */
export function splitHeight(totalIn: number | null): { feet: number | null; inches: number | null } {
  if (totalIn === null) return { feet: null, inches: null };
  return { feet: Math.floor(totalIn / 12), inches: totalIn % 12 };
}

/** Join the editor's feet and inches fields back into total inches, or null when both are empty. */
export function joinHeight(feet: number | null, inches: number | null): number | null {
  if (feet === null && inches === null) return null;
  return (feet ?? 0) * 12 + (inches ?? 0);
}

/** US display for a total inches height, for example 71 becomes 5'11". */
export const formatHeightIn = (totalIn: number): string => {
  const { feet, inches } = splitHeight(totalIn);
  return `${feet}'${inches}"`;
};

/** Pounds display, for example 181 becomes 181 lb. */
export const formatWeightLb = (lb: number): string => `${lb} lb`;

/** Endowment display with the inch mark, for example 6.5 becomes 6.5" and 7 becomes 7". */
export const formatEndowmentIn = (v: number): string => `${normalizeEndowmentIn(v)}"`;

/** Stats columns as stored after migration 067. */
export type ImperialStatsRow = {
  height_in: number | null;
  weight_lb: number | null;
  endowment_in: number | null;
};

/** The stats shape every profile API returns: imperial field names, endowment as a number. */
export type ImperialStatsApi = {
  heightIn: number | null;
  weightLb: number | null;
  endowmentIn: number | null;
};

export function statsRowToApi(row: ImperialStatsRow | null | undefined): ImperialStatsApi {
  return {
    heightIn: row?.height_in ?? null,
    weightLb: row?.weight_lb ?? null,
    endowmentIn: row?.endowment_in === null || row?.endowment_in === undefined ? null : Number(row.endowment_in),
  };
}
