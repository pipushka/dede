import type { AppState, BloodColorRange, Character, Component, Species } from "./types";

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

export function spectrumTones(hex: string): string[] {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
  }
  h = (h + 360) % 360;
  const l = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return [0.18, 0.25, 0.32, 0.40, 0.48, 0.56, 0.64, 0.73, 0.82].map((lightness) => {
    const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = lightness - c / 2;
    const [rr, gg, bb] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return toHex([(rr + m) * 255, (gg + m) * 255, (bb + m) * 255]);
  });
}

type HslColor = { h: number; s: number; l: number };

function hexToHsl(hex: string): HslColor {
  const [r, g, b] = toRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
  }
  const l = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  return { h: (h + 360) % 360, s: saturation, l };
}

function hslToHex({ h, s, l }: HslColor): string {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [rr, gg, bb] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return toHex([(rr + m) * 255, (gg + m) * 255, (bb + m) * 255]);
}

/**
 * Получает цвет в произвольной точке спектра.
 * forward проходит цветовой круг по возрастанию hue (например, жёлтый → зелёный → синий),
 * backward — в обратную сторону (например, жёлтый → красный → фиолетовый → синий).
 */
export function colorAtBloodRange(range: BloodColorRange, position: number): string {
  const t = clamp(Number(position) / 100, 0, 1);
  const a = hexToHsl(normColor(range.start));
  const b = hexToHsl(normColor(range.end));
  // Для почти серых цветов берём hue второго цветного края, чтобы избежать случайного скачка оттенка.
  const ah = a.s < 0.015 ? b.h : a.h;
  const bh = b.s < 0.015 ? ah : b.h;
  const forward = (bh - ah + 360) % 360;
  const delta = range.direction === "backward" ? (forward === 0 ? 0 : forward - 360) : forward;
  return hslToHex({
    h: ah + delta * t,
    s: a.s + (b.s - a.s) * t,
    l: a.l + (b.l - a.l) * t,
  });
}

export function bloodRangeGradient(range: BloodColorRange): string {
  const stopCount = 9;
  const stops = Array.from({ length: stopCount }, (_, i) => {
    const position = (i / (stopCount - 1)) * 100;
    return `${colorAtBloodRange(range, position)} ${position}%`;
  });
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}

function legacyBloodColorForLevel(species: Species, blood: string): string {
  const group = blood.replace(/[+-]$/, "") as "R" | "RE" | "E";
  const base = normColor(species.bloodBaseColors?.[group], species.bloodColor);
  const { h, s, l } = hexToHsl(base);
  const isPlus = blood.endsWith("+");
  return hslToHex({
    h: h + (isPlus ? -3 : 5),
    s,
    l: clamp(l + (isPlus ? 0.13 : -0.13), 0.12, 0.9),
  });
}

export function bloodColorForLevel(species: Species, blood: string): string {
  const group = blood.replace(/[+-]$/, "") as "R" | "RE" | "E";
  const range = species.bloodRanges?.[group];
  if (range) {
    const position = blood.endsWith("+") ? range.plusPosition : range.minusPosition;
    return colorAtBloodRange(range, position);
  }
  // Совместимость со старыми сохранениями: до настройки нового спектра цвета остаются прежними.
  return legacyBloodColorForLevel(species, blood);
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
/** Кровные родственники по прямой линии: сам персонаж, все его предки
 * (родители, бабушки/дедушки и выше) и все потомки (дети, внуки и ниже).
 * Партнёры и те, кто пришёл в семью (муж дочери, жена сына и т.д.), а также
 * боковые ветви родственниками не считаются.
 */
export function lineageOf(chars: Character[], id: string) {
  const byId = new Map(chars.map((character) => [character.id, character]));
  if (!byId.has(id)) return new Set<string>();

  const childrenOf = new Map<string, string[]>();
  chars.forEach((character) => {
    (character.parents || []).forEach((parentId) => {
      if (parentId === character.id || !byId.has(parentId)) return;
      childrenOf.set(parentId, [...(childrenOf.get(parentId) || []), character.id]);
    });
  });

  const relatives = new Set<string>([id]);
  const walk = (start: string, next: (cid: string) => string[]) => {
    const seen = new Set<string>([start]);
    const stack = [start];
    while (stack.length) {
      const cur = stack.pop()!;
      next(cur).forEach((n) => {
        if (seen.has(n)) return;
        seen.add(n);
        relatives.add(n);
        stack.push(n);
      });
    }
  };
  // Только вверх по родителям.
  walk(id, (cid) => (byId.get(cid)?.parents || []).filter((p) => p !== cid && byId.has(p)));
  // Только вниз по детям.
  walk(id, (cid) => childrenOf.get(cid) || []);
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
    c.socialRelations = Array.isArray(c.socialRelations)
      ? c.socialRelations.filter((r) => r && ids.has(r.characterId) && r.characterId !== c.id)
      : [];
    c.comp = c.comp?.length ? c.comp : [];
  });
  return s;
}
