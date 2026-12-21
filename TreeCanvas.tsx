import { memo, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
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

const EDGE = "#9AA79F";
const PARTNER_EDGE = "#B8B5AA";
const PLUS_COLOR = "#D8D5CC";

type Point = { x: number; y: number };
type Segment = { a: Point; b: Point };

function cubicPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

function sampleCubic(p0: Point, p1: Point, p2: Point, p3: Point, steps = 18): Point[] {
  return Array.from({ length: steps + 1 }, (_, index) => cubicPoint(p0, p1, p2, p3, index / steps));
}

function orientation(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsCross(a: Segment, b: Segment): boolean {
  const o1 = orientation(a.a, a.b, b.a);
  const o2 = orientation(a.a, a.b, b.b);
  const o3 = orientation(b.a, b.b, a.a);
  const o4 = orientation(b.a, b.b, a.b);
  return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
}

function pointInsideRect(point: Point, rect: { left: number; right: number; top: number; bottom: number }): boolean {
  return point.x > rect.left && point.x < rect.right && point.y > rect.top && point.y < rect.bottom;
}

function pointSegmentDistance(point: Point, segment: Segment): number {
  const dx = segment.b.x - segment.a.x;
  const dy = segment.b.y - segment.a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - segment.a.x, point.y - segment.a.y);
  const t = Math.max(0, Math.min(1, ((point.x - segment.a.x) * dx + (point.y - segment.a.y) * dy) / lengthSquared));
  const projection = { x: segment.a.x + t * dx, y: segment.a.y + t * dy };
  return Math.hypot(point.x - projection.x, point.y - projection.y);
}

function segmentDistance(a: Segment, b: Segment): number {
  if (segmentsCross(a, b)) return 0;
  return Math.min(
    pointSegmentDistance(a.a, b),
    pointSegmentDistance(a.b, b),
    pointSegmentDistance(b.a, a),
    pointSegmentDistance(b.b, a),
  );
}

const TreeContent = memo(function TreeContent({ chars, state, layout, s, selectedId, lineage, matches }: ContentProps) {
  const R = Math.round;
  const N = (value: number) => Number((value * s).toFixed(2));
  const lineWidth = Math.max(0.8, 1.25 * s);
  const dimmed = (id: string) => (selectedId !== null && lineage !== null && !lineage.has(id)) || (matches !== null && !matches.has(id));
  const edgeOpacity = (ids: string[]) => ids.some((id) => !dimmed(id)) ? 0.8 : 0.1;
  const paths: ReactNode[] = [];

  const plus = (x: number, y: number, key: string, opacity: number) => (
    <text
      key={key}
      x={N(x)}
      y={N(y)}
      textAnchor="middle"
      dominantBaseline="central"
      fill={PLUS_COLOR}
      fontSize={Math.max(8, 12 * s)}
      fontWeight="700"
      stroke="#323232"
      strokeWidth={Math.max(0.7, 1.1 * s)}
      paintOrder="stroke"
      opacity={opacity}
    >+</text>
  );

  // Партнёрские группы: плюс размещается в реальном промежутке между карточками.
  const groupedPairKeys = new Set<string>();
  layout.partnerGroups.forEach(({ hub, partners }) => {
    const hp = layout.pos[hub];
    if (!hp) return;
    partners.forEach((partnerId, index) => {
      const pp = layout.pos[partnerId];
      if (!pp) return;
      groupedPairKeys.add([hub, partnerId].sort().join("|"));
      const gapX = pp.x < hp.x
        ? pp.x + NODE_W + (hp.x - (pp.x + NODE_W)) / 2
        : hp.x + NODE_W + (pp.x - (hp.x + NODE_W)) / 2;
      const markerY = pp.y + LABEL_H + PLATE_H / 2;
      paths.push(plus(gapX, markerY, `group-plus-${hub}-${partnerId}-${index}`, edgeOpacity([hub, partnerId])));
    });
  });

  // Партнёрские пары вне многострочной сетки.
  layout.partnerPairs.forEach(([a, b]) => {
    if (groupedPairKeys.has([a, b].sort().join("|"))) return;
    const pa = layout.pos[a];
    const pb = layout.pos[b];
    if (!pa || !pb) return;
    const opacity = edgeOpacity([a, b]);
    if (Math.abs(pa.y - pb.y) < 1) {
      const left = pa.x <= pb.x ? pa : pb;
      const right = pa.x <= pb.x ? pb : pa;
      const leftEdge = left.x + NODE_W;
      const rightEdge = right.x;
      const midX = (leftEdge + rightEdge) / 2;
      const midY = left.y + LABEL_H + PLATE_H / 2;
      if (rightEdge - leftEdge > 14) {
        paths.push(
          <path
            key={`pair-line-${a}-${b}`}
            d={`M${N(leftEdge)} ${N(midY)}H${N(rightEdge)}`}
            fill="none"
            stroke={PARTNER_EDGE}
            strokeWidth={lineWidth}
            strokeLinecap="round"
            opacity={opacity}
          />,
        );
      }
      paths.push(plus(midX, midY, `pair-plus-${a}-${b}`, opacity));
    } else {
      const start = { x: pa.x + NODE_W / 2, y: pa.y + NODE_H };
      const end = { x: pb.x + NODE_W / 2, y: pb.y + NODE_H };
      const midY = (start.y + end.y) / 2;
      const curve = Math.max(8, Math.min(32, Math.abs(end.y - start.y) * 0.3));
      const d = `M${N(start.x)} ${N(start.y)} C${N(start.x)} ${N(start.y + curve)} ${N(end.x)} ${N(end.y - curve)} ${N(end.x)} ${N(end.y)}`;
      paths.push(
        <path key={`pair-route-${a}-${b}`} d={d} fill="none" stroke={PARTNER_EDGE} strokeWidth={lineWidth} strokeLinecap="round" opacity={opacity} />,
      );
      paths.push(plus((start.x + end.x) / 2, midY, `pair-plus-${a}-${b}`, opacity));
    }
  });

  // ПРОИСХОЖДЕНИЕ: каждый ID родителя соединяется только с конкретным ребёнком.
  // Нет общих семейных стволов, горизонтальных шин и слияния линий братьев/сестёр.
  const parentIdsByChild = new Map<string, string[]>();
  const childrenByParent = new Map<string, Character[]>();
  chars.forEach((child) => {
    const parents = Array.from(new Set((child.parents || []).filter((id) => id !== child.id && Boolean(layout.pos[id])))).slice(0, 2);
    if (!parents.length || !layout.pos[child.id]) return;
    parentIdsByChild.set(child.id, parents);
    parents.forEach((parentId) => {
      const siblings = childrenByParent.get(parentId) || [];
      if (!siblings.some((item) => item.id === child.id)) siblings.push(child);
      childrenByParent.set(parentId, siblings);
    });
  });

  const obstacles = chars
    .filter((character) => Boolean(layout.pos[character.id]))
    .map((character) => {
      const p = layout.pos[character.id];
      return {
        id: character.id,
        rect: { left: p.x - 7, right: p.x + NODE_W + 7, top: p.y - 7, bottom: p.y + NODE_H + 7 },
      };
    });
  const routedSegments: Segment[] = [];

  // Стабильный порядок позволяет новому маршруту обходить уже проложенные.
  const parentEntries = Array.from(childrenByParent.entries()).sort((a, b) => {
    const pa = layout.pos[a[0]];
    const pb = layout.pos[b[0]];
    return (pa?.y ?? 0) - (pb?.y ?? 0) || (pa?.x ?? 0) - (pb?.x ?? 0);
  });

  parentEntries.forEach(([parentId, children]) => {
    const parentPos = layout.pos[parentId];
    if (!parentPos) return;
    // Важно сохранять порядок X: так линии от одного родителя к разным детям
    // идут веером и не перекрещиваются друг с другом из-за перестановки целей.
    const orderedChildren = [...children].sort((a, b) => {
      const pa = layout.pos[a.id];
      const pb = layout.pos[b.id];
      return pa.x - pb.x || pa.y - pb.y || a.id.localeCompare(b.id);
    });
    const sourceSpread = Math.min(42, NODE_W * 0.28);

    orderedChildren.forEach((child, childIndex) => {
      const childPos = layout.pos[child.id];
      if (!childPos) return;
      const parentIds = parentIdsByChild.get(child.id) || [parentId];
      const orderedParents = [...parentIds].sort((a, b) => layout.pos[a].x - layout.pos[b].x || a.localeCompare(b));
      const parentIndex = orderedParents.indexOf(parentId);
      const sourceOffset = orderedChildren.length <= 1
        ? 0
        : -sourceSpread + (2 * sourceSpread * childIndex) / (orderedChildren.length - 1);
      const targetOffset = orderedParents.length === 2 ? (parentIndex === 0 ? -19 : 19) : 0;
      const start: Point = { x: parentPos.x + NODE_W / 2 + sourceOffset, y: parentPos.y + NODE_H };
      const end: Point = { x: childPos.x + NODE_W / 2 + targetOffset, y: childPos.y };
      const gap = end.y - start.y;
      if (gap <= 1) return;

      const handle = Math.min(48, gap * 0.34);
      const bend = Math.min(24, Math.max(3, gap * 0.12));
      const baseLane = (start.x + end.x) / 2;
      const laneOffsets = [0, -28, 28, -56, 56, -88, 88, -124, 124, -164, 164, -212, 212, -268, 268];
      const excludedIds = new Set([parentId, child.id]);
      let best: { laneX: number; points: Point[]; score: number } | null = null;

      laneOffsets.forEach((laneOffset) => {
        const laneX = baseLane + laneOffset;
        const p0 = start;
        const p1 = { x: start.x, y: start.y + handle };
        const p2 = { x: laneX, y: (start.y + end.y) / 2 - bend };
        const p3 = { x: laneX, y: (start.y + end.y) / 2 };
        const q1 = { x: laneX, y: (start.y + end.y) / 2 + bend };
        const q2 = { x: end.x, y: end.y - handle };
        const q3 = end;
        const firstHalf = sampleCubic(p0, p1, p2, p3, 14);
        const secondHalf = sampleCubic(p3, q1, q2, q3, 14);
        const points = [...firstHalf, ...secondHalf.slice(1)];
        const segments = points.slice(1).map((point, index) => ({ a: points[index], b: point }));

        let obstacleHits = 0;
        points.forEach((point, index) => {
          if (index === 0 || index === points.length - 1) return;
          if (obstacles.some((item) => !excludedIds.has(item.id) && pointInsideRect(point, item.rect))) obstacleHits += 1;
        });
        let crossings = 0;
        let closeRuns = 0;
        segments.forEach((segment) => {
          routedSegments.forEach((existing) => {
            const distance = segmentDistance(segment, existing);
            if (distance < 1.5) crossings += 1;
            else if (distance < 8) closeRuns += (8 - distance) / 8;
          });
        });
        const length = segments.reduce((sum, segment) => sum + Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y), 0);
        const score = obstacleHits * 100000 + crossings * 12000 + closeRuns * 420 + Math.abs(laneOffset) * 1.8 + length * 0.015;
        if (!best || score < best.score) best = { laneX, points, score };
      });

      if (!best) return;
      const chosen = best as { laneX: number; points: Point[]; score: number };
      const segments = chosen.points.slice(1).map((point, index) => ({ a: chosen.points[index], b: point }));
      routedSegments.push(...segments);
      const middleY = (start.y + end.y) / 2;
      const d = [
        `M${N(start.x)} ${N(start.y)}`,
        `C${N(start.x)} ${N(start.y + handle)} ${N(chosen.laneX)} ${N(middleY - bend)} ${N(chosen.laneX)} ${N(middleY)}`,
        `C${N(chosen.laneX)} ${N(middleY + bend)} ${N(end.x)} ${N(end.y - handle)} ${N(end.x)} ${N(end.y)}`,
      ].join(" ");
      paths.push(
        <path
          key={`parent-child-${parentId}-${child.id}`}
          d={d}
          fill="none"
          stroke={EDGE}
          strokeWidth={lineWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={edgeOpacity([parentId, child.id])}
        />,
      );
    });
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
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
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
    ref.current?.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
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
