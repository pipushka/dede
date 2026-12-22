import type { AppState, CharDraft, CharFact, Character, Component, PairRule, Species } from "./types";
import { BLOOD_LEVELS, DEFAULT_PAIR } from "./data";
import {
  blend,
  chance,
  clamp,
  jitterColor,
  normalizeComp,
  pairKey,
  pick,
  primarySpeciesId,
  rnd,
  speciesShares,
  uid,
  bloodColorForLevel,
} from "./utils";

export function getPairRule(state: AppState, a: string, b: string): PairRule {
  const key = pairKey(a, b);
  return state.pairRules.find((p) => p.key === key) || { key, ...DEFAULT_PAIR, facts: [] };
}

export function weightedBlood(freq: Record<string, number>) {
  const entries = BLOOD_LEVELS.map((g) => ({ g, w: Math.max(0, Number(freq?.[g]) || 0) }));
  const total = entries.reduce((n, e) => n + e.w, 0);
  if (total <= 0) return pick(BLOOD_LEVELS);
  let roll = Math.random() * total;
  for (const e of entries) {
    roll -= e.w;
    if (roll <= 0) return e.g;
  }
  return entries[entries.length - 1].g;
}

export interface RollInput {
  parents: Character[];
  speciesId: string;
  race: string; // "__any__" — случайная раса вида
  blood: string; // "auto" либо конкретная насыщенность
  birthYear?: number;
}

export type RollResult = Pick<
  CharDraft,
  "comp" | "blood" | "color" | "color2" | "gradient" | "viscosity" | "toxicity" | "scent" | "facts" | "condition" | "geneticNote" | "birthYear"
>;

const compSig = (c: Component[]) =>
  c
    .map((x) => `${x.speciesId}:${x.race}:${x.percent}`)
    .sort()
    .join("|");

export function rollCharacter(state: AppState, input: RollInput): RollResult {
  const sp = (id: string): Species | undefined => state.species.find((s) => s.id === id);
  const { parents } = input;
  const [A, B] = parents;
  let comp: Component[];
  let healthy = true;
  let dampened = false;
  let wA = 0.5;
  let rule: PairRule | null = null;
  const notes: string[] = [];

  if (!parents.length) {
    const s = sp(input.speciesId) || state.species[0];
    const race = input.race === "__any__" ? (s.races.length ? pick(s.races) : "") : input.race;
    comp = [{ speciesId: s.id, race, percent: 100 }];
  } else if (parents.length === 1) {
    comp = A.comp.map((c) => ({ ...c }));
  } else {
    const sa = primarySpeciesId(A);
    const sb = primarySpeciesId(B);
    const same = sa === sb;
    let mix: boolean;
    if (same) {
      mix = compSig(A.comp) !== compSig(B.comp) && chance(sp(sa)?.raceMixChance ?? 50);
    } else {
      rule = getPairRule(state, sa, sb);
      healthy = chance(rule.healthyChance);
      mix = rule.chimeraAllowed && chance(rule.chimeraChance);
    }
    wA = rnd(0.25, 0.75);
    if (mix) {
      comp = normalizeComp([
        ...A.comp.map((c) => ({ ...c, percent: c.percent * wA })),
        ...B.comp.map((c) => ({ ...c, percent: c.percent * (1 - wA) })),
      ]);
      notes.push("Кровь родителей смешалась");
    } else {
      const domA = Math.random() < 0.5;
      comp = (domA ? A : B).comp.map((c) => ({ ...c }));
      wA = domA ? 0.8 : 0.2;
      if (rule && !rule.chimeraAllowed) {
        dampened = true;
        notes.push("Химера невозможна: повторилась кровь одного из родителей, показатели подавлены");
      } else if (!same) {
        notes.push("Химера не образовалась: унаследована кровь одного из родителей");
      }
    }
    if (!healthy) notes.push("Низкая совместимость родительских кровей");
  }

  const mainId = primarySpeciesId({ comp });
  const ms = sp(mainId) || state.species[0];
  const shares = speciesShares(comp);

  /* насыщенность */
  const forced = input.blood && input.blood !== "auto" ? input.blood : "";
  let blood: string;
  if (forced && !parents.length) blood = forced;
  else if (parents.length) blood = chance(parents.length === 2 ? 60 : 70) ? pick(parents).blood : weightedBlood(ms.bloodFreq);
  else blood = weightedBlood(ms.bloodFreq);
  if (forced && parents.length) blood = forced;

  /* консистенция */
  const mixNum = (a: number, b: number) => (parents.length === 2 ? a * wA + b * (1 - wA) : parents.length === 1 ? a : NaN);
  const anyVisc = shares.some((s) => sp(s.speciesId)?.viscosityEnabled);
  let viscosity = 0;
  if (anyVisc) {
    const base = parents.length ? mixNum(A.viscosity, B?.viscosity ?? 0) : ms.viscosity;
    viscosity = clamp(Math.round(base + rnd(-ms.viscosityRandom, ms.viscosityRandom)), 0, 10);
  }
  const tBase = parents.length ? mixNum(A.toxicity, B?.toxicity ?? 0) : ms.toxicity;
  let toxicity = clamp(Math.round(tBase + rnd(-ms.toxicityRandom, ms.toxicityRandom)), 0, 10);
  if (dampened) {
    viscosity = Math.round(viscosity * 0.6);
    toxicity = Math.round(toxicity * 0.6);
  }

  /* цвет */
  const pg = anyVisc ? clamp(ms.gradientChance * (0.35 + (viscosity / 10) * 0.65), 0, 100) : 0;
  let color: string, color2: string, gradient = false;
  const eff = (p: Character) => (p.gradient ? blend(p.color, p.color2, 0.5) : p.color);
  const gradeColor = bloodColorForLevel(ms, blood);
  if (!parents.length) {
    color = jitterColor(gradeColor, 12);
    color2 = jitterColor(blend(gradeColor, "#e9d5d3", 0.45), 10);
    gradient = chance(pg);
  } else if (parents.length === 1) {
    color = jitterColor(A.color, 8);
    color2 = jitterColor(A.color2 || A.color, 8);
    gradient = A.gradient;
  } else {
    const dom = wA >= 0.5 ? A : B;
    if (chance(pg)) {
      gradient = true;
      color = jitterColor(wA >= 0.5 ? A.color : B.color, 6);
      color2 = jitterColor(wA >= 0.5 ? (B.gradient ? B.color2 : B.color) : (A.gradient ? A.color2 : A.color), 6);
    } else if (chance(ms.colorBlendChance)) {
      color = jitterColor(blend(eff(A), eff(B), 1 - wA), 8);
      color2 = color;
    } else {
      color = jitterColor(dom.color, 6);
      color2 = jitterColor(dom.color2 || dom.color, 6);
      gradient = dom.gradient && anyVisc;
    }
  }

  // Градация насыщенности задаёт цветовой диапазон (плюс светлее, минус темнее),
  // но наследование родительского оттенка остаётся заметным.
  if (parents.length) {
    color = jitterColor(blend(color, gradeColor, 0.22), 5);
    color2 = gradient ? jitterColor(blend(color2 || color, gradeColor, 0.16), 5) : color;
  }

  /* запах */
  const scentPool = ms.scents.length ? ms.scents : [""];
  let scent: string;
  if (parents.length && chance(88)) {
    const list = parents.map((p) => p.scent).filter(Boolean);
    scent = list.length ? (parents.length === 2 && list.length === 2 ? (Math.random() < wA ? list[0] : list[1]) : list[0]) : pick(scentPool);
  } else scent = pick(scentPool);

  /* факты */
  const facts: CharFact[] = [];
  const seen = new Set<string>();
  const add = (f: CharFact) => {
    const k = f.text.trim().toLowerCase();
    if (!k || seen.has(k)) return;
    seen.add(k);
    facts.push(f);
  };
  const lookupChance = (f: CharFact) => {
    for (const s of state.species) {
      const x = s.facts.find((q) => q.id === f.id);
      if (x) return x.chance;
    }
    for (const r of state.pairRules) {
      const x = r.facts.find((q) => q.id === f.id);
      if (x) return x.chance;
    }
    return 50;
  };
  parents.forEach((p) => p.facts.forEach((f) => chance(lookupChance(f)) && add({ ...f })));
  shares.forEach((sh) => {
    const s = sp(sh.speciesId);
    s?.facts.forEach((f) => {
      const factor = parents.length ? 0.25 : 1;
      if (chance(f.chance * factor * (sh.percent / 100))) add({ id: f.id, text: f.text, sentiment: f.sentiment, source: s.single.toUpperCase() });
    });
  });
  if (rule) {
    const sa = sp(primarySpeciesId(A))?.single.toUpperCase();
    const sb = sp(primarySpeciesId(B))?.single.toUpperCase();
    rule.facts.forEach((f) => chance(f.chance) && add({ id: f.id, text: f.text, sentiment: f.sentiment, source: `${sa}×${sb}` }));
    if (!healthy && chance(rule.debuffChance)) {
      add({ id: uid("d"), text: "Нестабильная кровь (несовместимость родителей)", sentiment: "negative", source: `${sa}×${sb}` });
    }
  }

  /* год рождения */
  const years = parents.map((p) => p.birthYear).filter((y): y is number => typeof y === "number");
  const birthYear = years.length ? Math.round(years.reduce((a, b) => a + b, 0) / years.length + rnd(20, 32)) : input.birthYear;

  return {
    comp,
    blood,
    color,
    color2,
    gradient,
    viscosity,
    toxicity,
    scent,
    facts,
    condition: healthy ? "Здоров" : "Ослаблен",
    geneticNote: notes.join(". "),
    birthYear,
  };
}
