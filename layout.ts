import type { Character, Species } from "./types";
import { pairKey, primarySpeciesId } from "./utils";

export const NODE_W = 148;
export const LABEL_H = 15;
export const PLATE_H = 34;
export const NODE_H = LABEL_H + PLATE_H;
const ROW_GAP = 40;
export const ROW_H = NODE_H + ROW_GAP;
const BLOCK_GAP = 14;
export const PARTNER_GAP = 22;
const COMP_GAP = 38;
const PAD = 48;

export interface Layout {
  pos: Record<string, { x: number; y: number }>;
  width: number;
  height: number;
  partnerPairs: [string, string][];
}

interface Block {
  members: string[];
  gen: number;
  left: number;
  w: number;
  h: number;
  offsets: Record<string, { x: number; y: number }>;
}

class DSU {
  p = new Map<string, string>();
  find(a: string): string {
    if (!this.p.has(a)) this.p.set(a, a);
    let r = a;
    while (this.p.get(r) !== r) r = this.p.get(r)!;
    this.p.set(a, r);
    return r;
  }
  union(a: string, b: string) {
    this.p.set(this.find(a), this.find(b));
  }
}

export function computeLayout(chars: Character[], species: Species[]): Layout {
  const byId = new Map(chars.map((c) => [c.id, c]));
  const order = new Map(chars.map((c, i) => [c.id, i]));
  const validParents = (c: Character) => c.parents.filter((p) => byId.has(p));

  /* партнёрские пары: явные + со-родители */
  const pairMap = new Map<string, [string, string]>();
  const addPair = (a: string, b: string) => {
    if (a === b || !byId.has(a) || !byId.has(b)) return;
    const k = pairKey(a, b);
    if (!pairMap.has(k)) pairMap.set(k, [a, b]);
  };
  chars.forEach((c) => {
    c.partners.forEach((p) => addPair(c.id, p));
    const ps = validParents(c);
    if (ps.length === 2) addPair(ps[0], ps[1]);
  });
  const partnerPairs = Array.from(pairMap.values());
  const adj = new Map<string, string[]>();
  partnerPairs.forEach(([a, b]) => {
    adj.set(a, [...(adj.get(a) || []), b]);
    adj.set(b, [...(adj.get(b) || []), a]);
  });

  /* поколения (партнёры — в одной строке) */
  const gen = new Map<string, number>(chars.map((c) => [c.id, 0]));
  for (let it = 0; it < chars.length + 3; it++) {
    let changed = false;
    chars.forEach((c) => {
      const ps = validParents(c);
      if (ps.length) {
        const g = Math.max(...ps.map((p) => gen.get(p)!)) + 1;
        if (g > gen.get(c.id)!) {
          gen.set(c.id, g);
          changed = true;
        }
      }
    });
    partnerPairs.forEach(([a, b]) => {
      const m = Math.max(gen.get(a)!, gen.get(b)!);
      if (gen.get(a) !== m || gen.get(b) !== m) {
        gen.set(a, m);
        gen.set(b, m);
        changed = true;
      }
    });
    if (!changed) break;
  }

  /* блоки (группы партнёров) */
  const blockDsu = new DSU();
  chars.forEach((c) => blockDsu.find(c.id));
  partnerPairs.forEach(([a, b]) => blockDsu.union(a, b));
  const blockMembers = new Map<string, string[]>();
  chars.forEach((c) => {
    const r = blockDsu.find(c.id);
    blockMembers.set(r, [...(blockMembers.get(r) || []), c.id]);
  });
  const orderMembers = (ids: string[]) => {
    if (ids.length <= 2) return ids;
    const start = [...ids].sort((a, b) => (adj.get(a)?.length || 0) - (adj.get(b)?.length || 0) || order.get(a)! - order.get(b)!)[0];
    const seen = new Set<string>();
    const out: string[] = [];
    const walk = (id: string) => {
      if (seen.has(id)) return;
      seen.add(id);
      out.push(id);
      (adj.get(id) || []).forEach(walk);
    };
    walk(start);
    ids.forEach((i) => !seen.has(i) && out.push(i));
    return out;
  };

  /* компоненты связности */
  const compDsu = new DSU();
  chars.forEach((c) => {
    compDsu.find(c.id);
    validParents(c).forEach((p) => compDsu.union(c.id, p));
  });
  partnerPairs.forEach(([a, b]) => compDsu.union(a, b));
  const comps = new Map<string, string[]>();
  chars.forEach((c) => {
    const r = compDsu.find(c.id);
    comps.set(r, [...(comps.get(r) || []), c.id]);
  });

  const speciesIdx = (id: string) => Math.max(0, species.findIndex((s) => s.id === id));

  interface CompLayout {
    pos: Record<string, { x: number; y: number }>;
    w: number;
    h: number;
    sp: number;
    size: number;
  }
  const results: CompLayout[] = [];

  comps.forEach((ids) => {
    const idSet = new Set(ids);
    const minGen = Math.min(...ids.map((i) => gen.get(i)!));
    const blocksByRoot = new Map<string, Block>();
    ids.forEach((id) => {
      const r = blockDsu.find(id);
      if (!blocksByRoot.has(r)) {
        const members = orderMembers(blockMembers.get(r)!);
        const offsets: Record<string, { x: number; y: number }> = {};
        let w = 0;
        let h = NODE_H;
        if (members.length <= 2) {
          members.forEach((member, index) => {
            offsets[member] = { x: index * (NODE_W + PARTNER_GAP), y: 0 };
          });
          w = members.length * NODE_W + (members.length - 1) * PARTNER_GAP;
        } else {
          // Один опорный персонаж слева, остальные партнёры — вертикальным списком справа.
          const hub = [...members].sort(
            (a, b) => (adj.get(b)?.length || 0) - (adj.get(a)?.length || 0) || order.get(a)! - order.get(b)!,
          )[0];
          const others = members.filter((member) => member !== hub);
          offsets[hub] = { x: 0, y: 0 };
          const stackStep = Math.round(NODE_H * 0.78);
          others.forEach((member, index) => {
            offsets[member] = { x: NODE_W + PARTNER_GAP, y: index * stackStep };
          });
          w = NODE_W * 2 + PARTNER_GAP;
          h = NODE_H + Math.max(0, others.length - 1) * stackStep;
        }
        blocksByRoot.set(r, { members, gen: gen.get(id)! - minGen, left: 0, w, h, offsets });
      }
    });
    const blocks = Array.from(blocksByRoot.values());
    const blockOf = new Map<string, Block>();
    blocks.forEach((b) => b.members.forEach((m) => blockOf.set(m, b)));
    const rows: Block[][] = [];
    blocks.forEach((b) => (rows[b.gen] = rows[b.gen] || []).push(b));
    for (let r = 0; r < rows.length; r++) rows[r] = rows[r] || [];
    const rowHeights = rows.map((row) => Math.max(NODE_H, ...row.map((b) => b.h)));
    const rowTops: number[] = [];
    let rowCursor = 0;
    rowHeights.forEach((height, index) => {
      rowTops[index] = rowCursor;
      rowCursor += height + ROW_GAP;
    });
    const minIdx = (b: Block) => Math.min(...b.members.map((m) => order.get(m)!));
    rows.forEach((row) => row.sort((a, b) => minIdx(a) - minIdx(b)));

    const personCx = (id: string) => {
      const b = blockOf.get(id)!;
      return b.left + b.offsets[id].x + NODE_W / 2;
    };
    const place = (row: Block[], desired: Map<Block, number>) => {
      row.sort((a, b) => desired.get(a)! - desired.get(b)! || a.left - b.left);
      let cursor = -Infinity;
      row.forEach((b) => {
        const left = Math.max(cursor, desired.get(b)! - b.w / 2);
        b.left = left;
        cursor = left + b.w + BLOCK_GAP;
      });
    };
    // начальная раскладка
    rows.forEach((row) => {
      let x = 0;
      row.forEach((b) => {
        b.left = x;
        x += b.w + BLOCK_GAP;
      });
    });
    const children = new Map<string, string[]>();
    ids.forEach((id) =>
      validParents(byId.get(id)!).forEach((p) => children.set(p, [...(children.get(p) || []), id])),
    );
    const down = (r: number) => {
      const d = new Map<Block, number>();
      rows[r].forEach((b) => {
        const ps = b.members.flatMap((m) => validParents(byId.get(m)!)).filter((p) => idSet.has(p));
        d.set(b, ps.length ? ps.reduce((n, p) => n + personCx(p), 0) / ps.length : b.left + b.w / 2);
      });
      place(rows[r], d);
    };
    const up = (r: number) => {
      const d = new Map<Block, number>();
      rows[r].forEach((b) => {
        const ch = b.members.flatMap((m) => children.get(m) || []);
        d.set(b, ch.length ? ch.reduce((n, c) => n + personCx(c), 0) / ch.length : b.left + b.w / 2);
      });
      place(rows[r], d);
    };
    const R = rows.length;
    const passes = 3;
    for (let k = 0; k < passes; k++) {
      for (let r = 1; r < R; r++) down(r);
      for (let r = R - 2; r >= 0; r--) up(r);
    }
    for (let r = 1; r < R; r++) down(r);

    const minLeft = Math.min(...blocks.map((b) => b.left));
    const pos: Record<string, { x: number; y: number }> = {};
    let maxRight = 0;
    blocks.forEach((b) => {
      b.members.forEach((m) => {
        const offset = b.offsets[m];
        pos[m] = { x: b.left - minLeft + offset.x, y: rowTops[b.gen] + offset.y };
      });
      maxRight = Math.max(maxRight, b.left - minLeft + b.w);
    });
    // доминирующий вид компоненты
    const tally = new Map<number, number>();
    ids.forEach((id) => {
      const si = speciesIdx(primarySpeciesId(byId.get(id)!));
      tally.set(si, (tally.get(si) || 0) + 1);
    });
    const sp = Array.from(tally.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
    results.push({ pos, w: maxRight, h: rowHeights.reduce((sum, height) => sum + height, 0) + Math.max(0, R - 1) * ROW_GAP, sp, size: ids.length });
  });

  results.sort((a, b) => a.sp - b.sp || b.size - a.size);
  const totalArea = results.reduce((n, r) => n + (r.w + COMP_GAP) * (r.h + COMP_GAP), 0);
  const maxW = Math.max(1800, Math.sqrt(totalArea) * 1.6, ...results.map((r) => r.w));

  const pos: Record<string, { x: number; y: number }> = {};
  let x = 0, y = 0, shelfH = 0, width = 0;
  results.forEach((r) => {
    if (x > 0 && x + r.w > maxW) {
      x = 0;
      y += shelfH + COMP_GAP;
      shelfH = 0;
    }
    Object.entries(r.pos).forEach(([id, p]) => (pos[id] = { x: PAD + x + p.x, y: PAD + y + p.y }));
    x += r.w + COMP_GAP;
    width = Math.max(width, x - COMP_GAP);
    shelfH = Math.max(shelfH, r.h);
  });
  return { pos, width: width + PAD * 2, height: y + shelfH + PAD * 2, partnerPairs };
}
