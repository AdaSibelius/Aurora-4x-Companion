import { z } from "zod";

export const MINERAL_NAMES = [
  "Duranium",
  "Neutronium",
  "Corbomite",
  "Tritanium",
  "Boronide",
  "Mercassium",
  "Vendarite",
  "Sorium",
  "Uridium",
  "Corundium",
  "Gallicite",
] as const;

export const MineralNameSchema = z.enum(MINERAL_NAMES);
export type MineralName = z.infer<typeof MineralNameSchema>;

export const MINERAL_BY_ID: Readonly<Record<number, MineralName>> = {
  1: "Duranium",
  2: "Neutronium",
  3: "Corbomite",
  4: "Tritanium",
  5: "Boronide",
  6: "Mercassium",
  7: "Vendarite",
  8: "Sorium",
  9: "Uridium",
  10: "Corundium",
  11: "Gallicite",
};

export const MineralStockpileSchema = z.object({
  Duranium: z.number(),
  Neutronium: z.number(),
  Corbomite: z.number(),
  Tritanium: z.number(),
  Boronide: z.number(),
  Mercassium: z.number(),
  Vendarite: z.number(),
  Sorium: z.number(),
  Uridium: z.number(),
  Corundium: z.number(),
  Gallicite: z.number(),
});

export type MineralStockpile = z.infer<typeof MineralStockpileSchema>;

export function emptyMineralStockpile(): MineralStockpile {
  return {
    Duranium: 0,
    Neutronium: 0,
    Corbomite: 0,
    Tritanium: 0,
    Boronide: 0,
    Mercassium: 0,
    Vendarite: 0,
    Sorium: 0,
    Uridium: 0,
    Corundium: 0,
    Gallicite: 0,
  };
}

export function addMineralStockpiles(
  a: MineralStockpile,
  b: MineralStockpile,
): MineralStockpile {
  const result = emptyMineralStockpile();
  for (const name of MINERAL_NAMES) {
    result[name] = a[name] + b[name];
  }
  return result;
}
