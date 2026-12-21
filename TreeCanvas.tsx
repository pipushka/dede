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

// Спокойные, неагрессивные оттенки: партнёрство — тёплый серо-бежевый,
// происхождение — приглушённый шалфейный. Красный не используется.
const EDGE = "#9BAAA2";
const PARTNER_EDGE = "#B4B1A7";
const PLUS_COLOR = "#E2DED4";

const TreeContent = memo(function TreeContent({ chars, state, layout, s, selectedId, lineage, matches }: ContentProps) {
  const R = Math.round;
  const dimmed = (id: string) => (selectedId !== null && lineage !== null && !lineage.has(id)) || (matches !== null && !matches.has(id));
  const edgeOpacity = (ids: string[]) => ids.some((id) => !dimmed(id)) ? 0.8 : 0.1;
  const paths: React.ReactNode[] = [];
  const plus = (x: number, y: number, key: string, opacity: number) => (
    <text
      key={key}
      x={R(x * s)}
      y={R(y * s)}
      textAnchor="middle"
      dominantBaseline="central"
      fill={PLUS_COLOR}
      fontSize={Math.max(12, 14 * s)}
      fontWeight="800"
      stroke="#323232"
      strokeWidth={Math.max(1.2, 1.5 * s)}
      paintOrder="stroke"
      opacity={opacity}
    >+</text>
  );

  // Партнёрские группы с общим центральным персонажем.
  // Плюс ставится точно в промежуток между карточками. В многострочной
  // сетке он остаётся на строке соответствующего партнёра, без длинных трасс.
  const groupedPairKeys = new Set<string>();
  layout.partnerGroups.forEach(({ hub, partners }) => {
    const hp = layout.pos[hub];
    if (!hp) return;
    partners.forEach((partnerId, index) => {
      const pp = layout.pos[partnerId];
      if (!pp) return;
      groupedPairKeys.add([hub, partnerId].sort().join("|"));
      const partnerOnLeft = pp.x < hp.x;
      const gapX = partnerOnLeft ? pp.x + NODE_W + (hp.x - (pp.x + NODE_W)) / 2 : hp.x + NODE_W + (pp.x - (hp.x + NODE_W)) / 2;
      const markerY = pp.y + LABEL_H + PLATE_H / 2;
      const opacity = edgeOpacity([hub, partnerId]);
      paths.push(plus(gapX, markerY, `group-plus-${hub}-${partnerId}-${index}`, opacity));
    });
  });

  // Обычные партнёрские пары, которые не входят в общую сетку.
  // Соединение тонкое и нейтральное, плюс обозначает место пары.
  layout.partnerPairs.forEach(([a, b]) => {
    if (groupedPairKeys.has([a, b].sort().join("|"))) return;
    const pa = layout.pos[a], pb = layout.pos[b];
    if (!pa || !pb) return;
    const opacity = edgeOpacity([a, b]);
    const ax = pa.x + NODE_W / 2;
    const bx = pb.x + NODE_W / 2;
    const ay = pa.y + LABEL_H + PLATE_H / 2;
    const by = pb.y + LABEL_H + PLATE_H / 2;

    if (Math.abs(pa.y - pb.y) < 1) {
      const left = pa.x <= pb.x ? pa : pb;
      const right = pa.x <= pb.x ? pb : pa;
      const leftEdge = left.x + NODE_W;
      const rightEdge = right.x;
      const midX = (leftEdge + rightEdge) / 2;
      const midY = left.y + LABEL_H + PLATE_H / 2;
      if (rightEdge - leftEdge > 14) {
        paths.push(<path key={`pair-line-${a}-${b}`} d={`M${R(leftEdge * s)} ${R(midY * s)}H${R(rightEdge * s)}`} fill="none" stroke={PARTNER_EDGE} strokeWidth={Math.max(1.2, 1.6 * s)} strokeLinecap="round" opacity={opacity} />);
      }
      paths.push(plus(midX, midY, `pair-plus-${a}-${b}`, opacity));
    } else {
      const midX = (ax + bx) / 2;
      const midY = (ay + by) / 2;
      const d = `M${R(ax * s)} ${R(ay * s)}H${R(midX * s)}V${R(by * s)}H${R(bx * s)}`;
      paths.push(<path key={`pair-route-${a}-${b}`} d={d} fill="none" stroke={PARTNER_EDGE} strokeWidth={Math.max(1.2, 1.6 * s)} strokeLinecap="round" strokeLinejoin="round" opacity={opacity} />);
      paths.push(plus(midX, by, `pair-plus-${a}-${b}`, opacity));
    }
  });

  // Связи происхождения строятся отдельно для каждой родительской пары.
  // У персонажа может быть максимум два родителя: ограничиваем связи здесь так же,
  // как в расчёте древа. Это не даёт старым/ошибочным данным соединить всех
  // партнёров в одну огромную перекладину.
  // Для детей одной пары рисуется общий ствол и одна аккуратная ветка поколения.
  const childGroups = new Map<string, { parents: string[]; children: Character[] }>();
  chars.forEach((child) => {
    const parents: string[] = Array.from(new Set<string>((child.parents || []).filter((id) => Boolean(layout.pos[id])))).slice(0, 2).sort();
    if (!parents.length) return;
    const childPos = layout.pos[child.id];
    if (!childPos) return;
    const key = `${parents.join("|")}@${childPos.y}`;
    const group: { parents: string[]; children: Character[] } = childGroups.get(key) || { parents, children: [] };
    group.children.push(child);
    childGroups.set(key, group);
  });

  childGroups.forEach(({ parents, children }, groupKey) => {
    const parentPositions = parents
      .map((id) => ({ id, p: layout.pos[id] }))
      .filter((item): item is { id: string; p: { x: number; y: number } } => Boolean(item.p));
    if (!parentPositions.length) return;
    children.sort((a, b) => layout.pos[a.id].x - layout.pos[b.id].x);

    const parentPoints = parentPositions.map(({ id, p }) => ({
      id,
      x: p.x + NODE_W / 2,
      bottom: p.y + NODE_H,
    }));
    const childPoints = children.map((child) => ({
      id: child.id,
      x: layout.pos[child.id].x + NODE_W / 2,
      top: layout.pos[child.id].y,
    }));

    const childTop = Math.min(...childPoints.map((point) => point.top));
    const busY = childTop - 14;
    // Точка сбора всегда ниже самой нижней карточки родителей, но с запасом
    // до детской ветки. Так линии не проходят через сами карточки.
    const joinY = Math.min(busY - 10, Math.max(...parentPoints.map((point) => point.bottom)) + 10);
    const firstX = Math.min(...parentPoints.map((point) => point.x));
    const lastX = Math.max(...parentPoints.map((point) => point.x));
    const centerX = parents.length > 1 ? (firstX + lastX) / 2 : parentPoints[0].x;
    const opacity = edgeOpacity([...parents, ...children.map((child) => child.id)]);

    const segments: string[] = [];
    parentPoints.forEach((point) => {
      segments.push(`M${R(point.x * s)} ${R(point.bottom * s)}V${R(joinY * s)}`);
    });
    if (parentPoints.length > 1) {
      segments.push(`M${R(firstX * s)} ${R(joinY * s)}H${R(lastX * s)}`);
    }
    segments.push(`M${R(centerX * s)} ${R(joinY * s)}V${R(busY * s)}`);

    if (childPoints.length > 1) {
      const minChildX = Math.min(...childPoints.map((point) => point.x));
      const maxChildX = Math.max(...childPoints.map((point) => point.x));
      segments.push(`M${R(minChildX * s)} ${R(busY * s)}H${R(maxChildX * s)}`);
    }
    childPoints.forEach((point) => {
      segments.push(`M${R(point.x * s)} ${R(busY * s)}V${R(point.top * s)}`);
    });

    paths.push(
      <path
        key={`family-branch-${groupKey}`}
        d={segments.join("")}
        fill="none"
        stroke={EDGE}
        strokeWidth={Math.max(1.25, 1.7 * s)}
        strokeLinejoin="round"
        strokeLinecap="round"
        opacity={opacity}
      />,
    );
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
