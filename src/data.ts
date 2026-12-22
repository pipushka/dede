import type { AppState, Species } from "./types";

export const STORAGE_KEY = "blood-archive-v2";
export const OLD_STORAGE_KEY = "blood-archive-v1";

export const BLOOD_LEVELS = ["R+", "R-", "RE+", "RE-", "E+", "E-"];

const LABEL_COLORS = [
  "#ff8f8a", "#7fc4df", "#8fd19e", "#b99be0", "#e6c27a", "#e79bc4", "#7fd1c4",
  "#e3a06c", "#a6b7f0", "#c9d283", "#d98f8f", "#9cc7a6", "#c4a0d9",
];

const PRESETS: { name: string; single: string; races: string[] }[] = [
  { name: "Ливры", single: "Ливр", races: ["Криксперы", "Алкаалиты"] },
  { name: "Икки", single: "Икки", races: [] },
  { name: "Крали", single: "Крали", races: [] },
  { name: "Врао", single: "Врао", races: [] },
];

export function defaultFacts() {
  return [];
}

export function makeSpecies(i: number): Species {
  const p = PRESETS[i];
  const n = String(i + 1).padStart(2, "0");
  return {
    id: `sp${i + 1}`,
    name: p?.name ?? `Вид ${n}`,
    single: p?.single ?? `Вид ${n}`,
    color: LABEL_COLORS[i % LABEL_COLORS.length],
    bloodColor: "#ff6f69",
    bloodBaseColors: { R: "#ff6f69", RE: "#ff6f69", E: "#ff6f69" },
    races: p?.races ?? [],
    bloodFreq: { "R+": 20, "R-": 10, "RE+": 25, "RE-": 15, "E+": 20, "E-": 10 },
    viscosityEnabled: true,
    viscosity: 3,
    viscosityRandom: 2,
    gradientChance: 35,
    toxicity: 5,
    toxicityRandom: 2,
    scents: ["Едкий"],
    colorBlendChance: 55,
    raceMixChance: 50,
    facts: [],
  };
}

export function initialState(): AppState {
  return {
    version: 2,
    species: Array.from({ length: 13 }, (_, i) => makeSpecies(i)),
    pairRules: [],
    characters: [],
    nextId: 1,
  };
}

export const DEFAULT_PAIR = {
  healthyChance: 70,
  chimeraChance: 45,
  chimeraAllowed: true,
  debuffChance: 30,
};
