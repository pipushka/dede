import { memo, useEffect, useMemo, useRef } from "react";
import { LABEL_H, NODE_H, NODE_W, PLATE_H, type Layout } from "./layout";
import type { AppState, Character } from "./types";
import { clamp, fullName, lineageOf, plateBackground, speciesLabel, textOn } from "./utils";

export interface View {
  x: number;
  y: number;
  s: number;
}

interface ContentProps {
  chars: Character[];
  state: AppState;
  layout: Layout;
  s: number;
  selectedId: string | null;
  lineage: Set<string> | null;
  matches: Set<string> | null;
}

// Линии намеренно строгие: только прямые горизонтальные и вертикальные
// сегменты с прямыми углами. Никаких кривых Безье и «верёвочных» изгибов.
const EDGE = "#A7AAA5";
const PARTNER_EDGE = "#B9B7AD";
const PLUS_COLOR = "#D8D5CC";

const TreeContent = memo(function TreeContent({ chars, state, layout, s, selectedId, lineage, matches }: ContentProps) {
  const R = Math.round;
  const N = (value: number) => Number((value * s).toFixed(2));
  const lineWidth = Math.max(0.75, 1.15 * s);
  const dimmed = (id: string) => (selectedId !== null && lineage !== null && !lineage.has(id)) || (matches !== null && !matches.has(id));
  // Линии остаются серыми и видимыми всегда, даже если один из концов
  // не является родственником выбранного персонажа.
  const edgeOpacity = (ids: string[]) => ids.every((id) => !dimmed(id)) ? 0.85 : 0.45;
  const paths: React.ReactNode[] = [];
  const plus = (x: number, y: number, key: string, opacity: number) => (
    <text key={key} x={N(x)} y={N(y)} textAnchor="middle" dominantBaseline="central"
      fill={PLUS_COLOR} fontSize={Math.max(8, 11 * s)} fontWeight="700"
      stroke="#323232" strokeWidth={Math.max(0.6, 0.9 * s)} paintOrder="stroke" opacity={opacity}>+</text>
  );
  const orthogonal = (key: string, d: string, color: string, opacity: number) => (
    <path key={key} d={d} fill="none" stroke={color} strokeWidth={lineWidth}
      strokeLinecap="butt" strokeLinejoin="miter" opacity={opacity} />
  );

  // Плюсы в сетке партнёров. Они не заменяют линии происхождения.
  const groupedPairKeys = new Set<string>();
  layout.partnerGroups.forEach(({ hub, partners }) => {
    const hp = layout.pos[hub];
    if (!hp) return;
    partners.forEach((partnerId, index) => {
      const pp = layout.pos[partnerId];
      if (!pp) return;
      groupedPairKeys.add([hub, partnerId].sort().join("|"));
      const left = pp.x < hp.x ? pp : hp;
      const right = pp.x < hp.x ? hp : pp;
      const gapX = (left.x + NODE_W + right.x) / 2;
      const markerY = pp.y + LABEL_H + PLATE_H / 2;
      paths.push(plus(gapX, markerY, `group-plus-${hub}-${partnerId}-${index}`, edgeOpacity([hub, partnerId])));
    });
  });

  // Пары родителей не получают отдельный знак партнёрства поверх генетической связи.
  const coParentKeys = new Set<string>();
  chars.forEach((child) => {
    const parents = Array.from(new Set((child.parents || []).filter((id) => id !== child.id && Boolean(layout.pos[id])))).slice(0, 2).sort();
    if (parents.length === 2) coParentKeys.add(parents.join("|"));
  });

  // Партнёрские связи: в одном ряду — короткая прямая; между рядами —
  // прямоугольная трасса с одним горизонтальным участком, без плавных дуг.
  layout.partnerPairs.forEach(([a, b]) => {
    const pairKey = [a, b].sort().join("|");
    if (groupedPairKeys.has(pairKey) || coParentKeys.has(pairKey)) return;
    const pa = layout.pos[a], pb = layout.pos[b];
    if (!pa || !pb) return;
    const opacity = edgeOpacity([a, b]);
    const sameRow = Math.abs(pa.y - pb.y) < 1;
    if (sameRow) {
      const left = pa.x <= pb.x ? pa : pb;
      const right = pa.x <= pb.x ? pb : pa;
      const x1 = left.x + NODE_W;
      const x2 = right.x;
      const y = left.y + LABEL_H + PLATE_H / 2;
      if (x2 > x1 + 8) paths.push(orthogonal(`pair-line-${pairKey}`, `M${N(x1)} ${N(y)}H${N(x2)}`, PARTNER_EDGE, opacity));
      paths.push(plus((x1 + x2) / 2, y, `pair-plus-${pairKey}`, opacity));
    } else {
      const upper = pa.y < pb.y ? pa : pb;
      const lower = pa.y < pb.y ? pb : pa;
      const x1 = upper.x + NODE_W / 2;
      const x2 = lower.x + NODE_W / 2;
      const y1 = upper.y + NODE_H;
      const y2 = lower.y;
      const laneY = y1 + Math.max(8, (y2 - y1) * 0.5);
      const d = `M${N(x1)} ${N(y1)}V${N(laneY)}H${N(x2)}V${N(y2)}`;
      paths.push(orthogonal(`pair-route-${pairKey}`, d, PARTNER_EDGE, opacity));
      paths.push(plus((x1 + x2) / 2, laneY, `pair-plus-${pairKey}`, opacity));
    }
  });

  // Каждый ребёнок получает собственный маршрут. Линии разных детей НЕ
  // объединяются в общий ствол/шину. У одного родителя — одна вертикально-
  // горизонтальная трасса; у двух — отдельная скоба для конкретного ребёнка.
  chars.forEach((child) => {
    const childPos = layout.pos[child.id];
    if (!childPos) return;
    const parentIds = Array.from(new Set((child.parents || []).filter((id) => id !== child.id && Boolean(layout.pos[id])))).slice(0, 2);
    if (!parentIds.length) return;
    const childX = childPos.x + NODE_W / 2;
    const childTop = childPos.y;
    const parentPositions = parentIds.map((id) => ({ id, p: layout.pos[id] })).filter((item) => item.p);
    if (!parentPositions.length) return;
    const opacity = edgeOpacity([child.id, ...parentIds]);

    if (parentPositions.length === 1) {
      const parent = parentPositions[0].p;
      const startX = parent.x + NODE_W / 2;
      const startY = parent.y + NODE_H;
      // Короткая прямоугольная трасса: вертикаль, горизонталь, вертикаль.
      // Если узлы стоят на одной оси, остаётся одна чистая вертикальная линия.
      if (Math.abs(startX - childX) < 1) {
        paths.push(orthogonal(`parent-${parentPositions[0].id}-${child.id}`, `M${N(startX)} ${N(startY)}V${N(childTop)}`, EDGE, opacity));
      } else {
        const laneY = startY + Math.max(8, (childTop - startY) * 0.5);
        const d = `M${N(startX)} ${N(startY)}V${N(laneY)}H${N(childX)}V${N(childTop)}`;
        paths.push(orthogonal(`parent-${parentPositions[0].id}-${child.id}`, d, EDGE, opacity));
      }
      return;
    }

    // Два родителя: отдельная скоба только для этой пары и этого ребёнка.
    // Точки входа разнесены по нижним краям карточек, вертикальные стойки
    // соединяются горизонтальной перекладиной, от её центра идёт спуск к ребёнку.
    const sorted = [...parentPositions].sort((a, b) => a.p.x - b.p.x);
    const left = sorted[0].p;
    const right = sorted[1].p;
    const leftX = left.x + NODE_W / 2;
    const rightX = right.x + NODE_W / 2;
    const topY = Math.max(left.y + NODE_H, right.y + NODE_H) + 10;
    const leftStartY = left.y + NODE_H;
    const rightStartY = right.y + NODE_H;
    const midX = (leftX + rightX) / 2;
    const childLaneY = Math.max(topY + 10, childTop - Math.min(18, Math.max(8, (childTop - topY) * 0.25)));
    const d = [
      `M${N(leftX)} ${N(leftStartY)}V${N(topY)}`,
      `M${N(rightX)} ${N(rightStartY)}V${N(topY)}`,
      `M${N(leftX)} ${N(topY)}H${N(rightX)}`,
      `M${N(midX)} ${N(topY)}V${N(childLaneY)}H${N(childX)}V${N(childTop)}`,
    ].join(" ");
    paths.push(orthogonal(`parents-${sorted.map((item) => item.id).join("-")}-${child.id}`, d, EDGE, opacity));
  });

  const labelSize = Math.max(6, 10.5 * s);
  const nameSize = Math.max(7, 16 * s);
  return (
    <>
      <svg
        style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }}
        width={R(layout.width * s)}
        height={R(layout.height * s)}
      >
        {paths}
      </svg>
      {chars.map((c) => {
        const p = layout.pos[c.id];
        if (!p) return null;
        const sel = c.id === selectedId;
        return (
          <div
            key={c.id}
            data-node={c.id}
            style={{
              position: "absolute",
              left: R(p.x * s),
              top: R(p.y * s),
              width: R(NODE_W * s),
              height: R(NODE_H * s),
              opacity: dimmed(c.id) ? 0.2 : 1,
              cursor: "pointer",
              zIndex: sel ? 5 : 1,
              transition: "opacity .15s",
              userSelect: "none",
            }}
          >
            <div
              style={{
                height: R(LABEL_H * s),
                fontSize: labelSize,
                lineHeight: `${R(LABEL_H * s)}px`,
                color: "#e8e4e3",
                fontWeight: 500,
                letterSpacing: "0.03em",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                textTransform: "uppercase",
              }}
            >
              {speciesLabel(c, state.species)} <span style={{ color: "#ffb3af" }}>{c.blood}</span>
            </div>
            <div
              style={{
                height: R(PLATE_H * s),
                background: plateBackground(c),
                color: textOn(c.color),
                display: "flex",
                alignItems: "center",
                padding: `0 ${R(8 * s)}px`,
                fontSize: nameSize,
                fontWeight: 700,
                textTransform: "uppercase",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                boxShadow: sel ? `0 0 0 ${Math.max(2, R(2 * s))}px #fff, 0 0 ${R(18 * s)}px ${R(4 * s)}px rgba(190,205,196,.55)` : "none",
              }}
              title={fullName({ ...c, surname: "" })}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{c.name}</span>
            </div>
          </div>
        );
      })}
    </>
  );
});

interface Props {
  state: AppState;
  layout: Layout;
  view: View;
  setView: (f: (v: View) => View) => void;
  selectedId: string | null;
  search: string;
  onNodeClick: (id: string) => void;
  onEmptyClick: () => void;
}

export default function TreeCanvas({ state, layout, view, setView, selectedId, search, onNodeClick, onEmptyClick }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; vx: number; vy: number; moved: boolean; node: string | null } | null>(null);

  const lineage = useMemo(
    () => (selectedId && state.characters.some((character) => character.id === selectedId) ? lineageOf(state.characters, selectedId) : null),
    [state.characters, selectedId],
  );
  const matches = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("ru");
    if (!q) return null;
    return new Set(
      state.characters
        .filter((c) => `${c.name} ${c.surname} ${speciesLabel(c, state.species)}`.toLocaleLowerCase("ru").includes(q))
        .map((c) => c.id),
    );
  }, [search, state.characters, state.species]);

  useEffect(() => {
    const el = ref.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      setView((v) => {
        const s2 = clamp(v.s * (e.deltaY < 0 ? 1.1 : 1 / 1.1), 0.25, 2.2);
        const k = s2 / v.s;
        return { s: s2, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [setView]);

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const node = (e.target as HTMLElement).closest("[data-node]")?.getAttribute("data-node") || null;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, node };
    ref.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 5) d.moved = true;
    if (d.moved) setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }));
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.moved) return;
    if (d.node) onNodeClick(d.node);
    else onEmptyClick();
  };

  return (
    <div
      ref={ref}
      className="canvas-bg absolute inset-0 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => (drag.current = null)}
    >
      <div style={{ position: "absolute", left: 0, top: 0, transform: `translate(${Math.round(view.x)}px, ${Math.round(view.y)}px)` }}>
        <TreeContent
          chars={state.characters}
          state={state}
          layout={layout}
          s={view.s}
          selectedId={selectedId}
          lineage={lineage}
          matches={matches}
        />
      </div>
      {!state.characters.length && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 w-[min(380px,80%)] -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="text-[22px] font-bold uppercase">Древо пока пусто</div>
          <div className="mt-2 text-[13px] uppercase leading-relaxed text-[#9c9998]">
            Нажмите на пустое поле, чтобы создать первого персонажа. Двигайте древо, зажав левую кнопку мыши.
          </div>
        </div>
      )}
    </div>
  );
}
