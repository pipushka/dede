import type { AppState, Character, Species } from "./types";
import { OLD_STORAGE_KEY, STORAGE_KEY, initialState, makeSpecies } from "./data";
import { clamp, normColor, sanitizeState } from "./utils";

/* eslint-disable @typescript-eslint/no-explicit-any */
function fixSpecies(raw: any[]): Species[] {
  const base = Array.from({ length: Math.max(13, raw.length) }, (_, i) => makeSpecies(i));
  return raw.map((r, i) => {
    const d = base[i] || makeSpecies(i);
    const rawRanges = r.bloodRanges && typeof r.bloodRanges === "object" ? r.bloodRanges : null;
    const bloodRanges = rawRanges ? Object.fromEntries((["R", "RE", "E"] as const).flatMap((grade) => {
      const range = rawRanges[grade];
      if (!range || typeof range !== "object") return [];
      return [[grade, {
        start: normColor(range.start, r.bloodColor || d.bloodColor),
        end: normColor(range.end, r.bloodColor || d.bloodColor),
        direction: range.direction === "backward" ? "backward" : "forward",
        minusPosition: clamp(Number(range.minusPosition ?? 0), 0, 100),
        plusPosition: clamp(Number(range.plusPosition ?? 100), 0, 100),
      }]];
    })) : undefined;
    return {
      ...d,
      ...r,
      bloodFreq: { ...d.bloodFreq, ...(r.bloodFreq || {}) },
      bloodBaseColors: r.bloodBaseColors
        ? { ...d.bloodBaseColors, ...r.bloodBaseColors }
        : { R: r.bloodColor || d.bloodColor, RE: r.bloodColor || d.bloodColor, E: r.bloodColor || d.bloodColor },
      bloodRanges: bloodRanges as Species["bloodRanges"],
      races: Array.isArray(r.races) ? r.races : d.races,
      scents: Array.isArray(r.scents) && r.scents.length ? r.scents : d.scents,
      facts: Array.isArray(r.facts) ? r.facts : [],
    } as Species;
  });
}

function migrateV1(v: any): AppState {
  const species: Species[] = fixSpecies(
    v.species.map((s: any) => {
      const races = (s.races || []).filter((r: string) => r && r !== "Основная раса");
      const o: any = {
        id: s.id,
        name: s.name,
        single: s.name,
        bloodColor: s.color,
        races,
        viscosityEnabled: !!s.viscosityEnabled,
        viscosity: Math.round((Number(s.viscosityBase) || 0) / 10),
        viscosityRandom: Math.round((Number(s.viscosityRandom) || 0) / 10),
        gradientChance: s.gradientChance,
        toxicity: Math.round((Number(s.toxicityBase) || 0) / 10),
        toxicityRandom: Math.round((Number(s.toxicityRandom) || 0) / 10),
        scents: s.scents,
        colorBlendChance: s.colorBlendChance,
        facts: s.facts,
      };
      return o;
    }),
  );
  const characters: Character[] = v.characters.map((c: any) => {
    const ids: string[] = c.speciesIds?.length ? c.speciesIds : [species[0].id];
    const comp = ids.map((id) => ({
      speciesId: id,
      race: ids.length === 1 && c.race && c.race !== "Основная раса" ? c.race : "",
      percent: Math.round(100 / ids.length),
    }));
    return {
      id: c.id,
      name: c.name || "Без имени",
      surname: c.surname || "",
      comp,
      blood: /[+-]$/.test(c.blood || "") ? c.blood : (c.blood || "R") + "+",
      color: c.color,
      color2: c.color2 || c.color,
      gradient: !!c.gradient,
      viscosity: clamp(Math.round((Number(c.viscosity) || 0) / 10), 0, 10),
      toxicity: clamp(Math.round((Number(c.toxicity) || 0) / 10), 0, 10),
      scent: c.scent || "",
      facts: (c.facts || []).map((f: any) => ({ id: f.id, text: f.text, sentiment: f.sentiment || "neutral" })),
      condition: c.condition === "Ослаблен" ? "Ослаблен" : "Здоров",
      parents: c.parents || [],
      partners: [],
      socialRelations: [],
      notes: c.notes || "",
      geneticNote: c.geneticNote || "",
    };
  });
  const pairRules = (Array.isArray(v.pairRules) ? v.pairRules : []).map((r: any, i: number) => ({
    key: String(r.key || `pair-${i}`),
    healthyChance: clamp(Number(r.healthyChance ?? 70), 0, 100),
    chimeraChance: clamp(Number(r.chimeraChance ?? 45), 0, 100),
    chimeraAllowed: r.chimeraAllowed !== false,
    debuffChance: clamp(Number(r.debuffChance ?? 30), 0, 100),
    facts: (Array.isArray(r.facts) ? r.facts : []).map((f: any, j: number) => ({
      id: String(f.id || `pair-fact-${i}-${j}`),
      text: String(f.text || ""),
      sentiment: f.sentiment === "positive" || f.sentiment === "negative" ? f.sentiment : "neutral",
      chance: clamp(Number(f.chance ?? 50), 0, 100),
    })),
  }));
  return sanitizeState({ version: 2, species, pairRules, characters, nextId: Number(v.nextId) || characters.length + 1 });
}

export function parseState(v: any): AppState | null {
  if (!v || !Array.isArray(v.species) || !Array.isArray(v.characters)) return null;
  if (v.version === 2) {
    return sanitizeState({
      version: 2,
      species: fixSpecies(v.species),
      pairRules: Array.isArray(v.pairRules) ? v.pairRules : [],
      characters: v.characters,
      nextId: Number(v.nextId) || v.characters.length + 1,
    });
  }
  return migrateV1(v);
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = parseState(JSON.parse(raw));
      if (p) return p;
    }
    const old = localStorage.getItem(OLD_STORAGE_KEY);
    if (old) {
      const p = parseState(JSON.parse(old));
      if (p) return p;
    }
  } catch (e) {
    console.warn("Не удалось прочитать сохранение", e);
  }
  return initialState();
}

export function saveState(s: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* переполнено */
  }
}
