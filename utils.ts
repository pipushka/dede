import type { AppState, Character, Component, Species } from "./types";

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
export const chance = (p: number) => Math.random() * 100 < p;
export const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const uid = (p = "f") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function normColor(hex?: string, fallback = "#ff6f69") {
  return /^#[0-9a-f]{6}$/i.test(hex || "") ? (hex as string) : fallback;
}
const toRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(normColor(hex).slice(i, i + 2), 16));
const toHex = (rgb: number[]) =>
  "#" + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
export function blend(a: string, b: string, t = 0.5) {
  const x = toRgb(a), y = toRgb(b);
  return toHex(x.map((v, i) => v * (1 - t) + y[i] * t));
}
export function jitterColor(hex: string, amount = 14) {
  return toHex(toRgb(hex).map((v) => v + rnd(-amount, amount)));
}
export function textOn(hex: string) {
  const [r, g, b] = toRgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#241c1d" : "#fff6f4";
}
export function plateBackground(c: Pick<Character, "color" | "color2" | "gradient">) {
  const a = normColor(c.color);
  return c.gradient ? `linear-gradient(90deg, ${a} 0%, ${a} 30%, ${normColor(c.color2, a)} 100%)` : a;
}

export function pairKey(a: string, b: string) {
  return [a, b].sort().join("|");
}

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/* ---------- состав крови ---------- */
export function normalizeComp(comp: Component[]): Component[] {
  const merged = new Map<string, Component>();
  comp.forEach((c) => {
    if (!(c.percent > 0)) return;
    const k = c.speciesId + "::" + c.race;
    const ex = merged.get(k);
    if (ex) ex.percent += c.percent;
    else merged.set(k, { ...c });
  });
  const list = Array.from(merged.values());
  if (!list.length) return comp.length ? [{ ...comp[0], percent: 100 }] : [];
  const total = list.reduce((n, c) => n + c.percent, 0);
  list.forEach((c) => (c.percent = (c.percent / total) * 100));
  list.sort((a, b) => b.percent - a.percent);
  // целые проценты, сумма 100
  const ints = list.map((c) => Math.floor(c.percent));
  let rest = 100 - ints.reduce((n, v) => n + v, 0);
  const order = list.map((c, i) => ({ i, f: c.percent - Math.floor(c.percent) })).sort((a, b) => b.f - a.f);
  for (let k = 0; rest > 0 && k < order.length; k++, rest--) ints[order[k].i]++;
  return list.map((c, i) => ({ ...c, percent: ints[i] })).filter((c) => c.percent > 0);
}

export function speciesShares(comp: Component[]) {
  const m = new Map<string, number>();
  comp.forEach((c) => m.set(c.speciesId, (m.get(c.speciesId) || 0) + c.percent));
  return Array.from(m.entries())
    .map(([speciesId, percent]) => ({ speciesId, percent }))
    .sort((a, b) => b.percent - a.percent);
}
export const primarySpeciesId = (c: { comp: Component[] }) => speciesShares(c.comp)[0]?.speciesId || "";
export const isPure = (c: { comp: Component[] }) => c.comp.length <= 1;

export function speciesLabel(c: Character, species: Species[]) {
  const byId = (id: string) => species.find((s) => s.id === id);
  return speciesShares(c.comp)
    .filter((s) => s.percent >= 5 || speciesShares(c.comp).length === 1)
    .map((s) => (byId(s.speciesId)?.single ?? "?").toUpperCase())
    .join("-");
}

export function compText(c: Character, species: Species[]) {
  const byId = (id: string) => species.find((s) => s.id === id);
  const main = primarySpeciesId(c);
  const label = (x: Component) => {
    const sp = byId(x.speciesId);
    const base = x.race || sp?.single || "?";
    return x.race && x.speciesId !== main ? `${base} (${sp?.single})` : base;
  };
  if (c.comp.length <= 1) return `ЧИСТЫЙ${c.comp[0] ? ` (${label(c.comp[0])})` : ""}`.toUpperCase();
  return `ХИМЕРА (${c.comp.map((x) => `${x.percent}% ${label(x)}`).join(", ")})`.toUpperCase();
}

/* ---------- родственные связи ---------- */
export function ancestorsOf(chars: Character[], id: string) {
  const map = new Map(chars.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = map.get(stack.pop()!);
    cur?.parents.forEach((p) => {
      if (!seen.has(p) && map.has(p)) {
        seen.add(p);
        stack.push(p);
      }
    });
  }
  return seen;
}
export function descendantsOf(chars: Character[], id: string) {
  const seen = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    chars.forEach((c) => {
      if (c.parents.includes(cur) && !seen.has(c.id)) {
        seen.add(c.id);
        stack.push(c.id);
      }
    });
  }
  return seen;
}
/** Все родственники в связанной семейной сети: предки, потомки, боковые ветви и партнёры.
 * Связи нормализуются в обе стороны: старые сохранения могли хранить партнёра
 * только у одного из двух персонажей, а родительство — только в карточке ребёнка.
 */
export function lineageOf(chars: Character[], id: string) {
  const byId = new Map(chars.map((character) => [character.id, character]));
  if (!byId.has(id)) return new Set<string>();

  const adjacency = new Map<string, Set<string>>();
  const connect = (a: string, b: string) => {
    if (a === b || !byId.has(a) || !byId.has(b)) return;
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a)!.add(b);
    adjacency.get(b)!.add(a);
  };

  chars.forEach((character) => {
    (character.parents || []).forEach((parentId) => connect(character.id, parentId));
    (character.partners || []).forEach((partnerId) => connect(character.id, partnerId));
  });

  const relatives = new Set<string>([id]);
  const queue = [id];
  let cursor = 0;
  while (cursor < queue.length) {
    const currentId = queue[cursor++];
    (adjacency.get(currentId) || []).forEach((relativeId) => {
      if (!relatives.has(relativeId)) {
        relatives.add(relativeId);
        queue.push(relativeId);
      }
    });
  }
  return relatives;
}

export function fullName(c: Character) {
  return `${c.name}${c.surname ? " " + c.surname : ""}`;
}

export function sanitizeState(s: AppState): AppState {
  const ids = new Set(s.characters.map((c) => c.id));
  s.characters.forEach((c) => {
    c.parents = (c.parents || []).filter((p) => ids.has(p) && p !== c.id).slice(0, 2);
    c.partners = (c.partners || []).filter((p) => ids.has(p) && p !== c.id);
    c.facts = c.facts || [];
    c.comp = c.comp?.length ? c.comp : [];
  });
  return s;
}
