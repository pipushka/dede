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

const EDGE = "#ff6f69";

const TreeContent = memo(function TreeContent({ chars, state, layout, s, selectedId, lineage, matches }: ContentProps) {
  const R = Math.round;
  const dimmed = (id: string) => (lineage ? !lineage.has(id) : false) || (matches ? !matches.has(id) : false);
  const paths: React.ReactNode[] = [];
  const plusY = (y: number) => R((y + LABEL_H + PLATE_H / 2) * s);

  // дочерние линии
  const sibCount = new Map<string, number>();
  chars.forEach((c) => {
    const cp = layout.pos[c.id];
    const ps = c.parents.filter((p) => layout.pos[p]);
    if (!cp || !ps.length) return;
    const key = [...ps].sort().join("|");
    const k = sibCount.get(key) || 0;
    sibCount.set(key, k + 1);
    const cx = R((cp.x + NODE_W / 2) * s);
    const ct = R(cp.y * s);
    const faded = lineage ? !(lineage.has(c.id) && ps.every((p) => lineage.has(p))) : false;
    ps.forEach((pid) => {
      const pp = layout.pos[pid];
      const px = R((pp.x + NODE_W / 2) * s);
      const pb = R((pp.y + NODE_H) * s);
      if (ct <= pb) return;
      const bus = Math.min(ct - 4, pb + R((12 + (k % 4) * 6) * s));
      paths.push(
        <path
          key={`${c.id}-${pid}`}
          d={`M${px} ${pb}V${bus}H${cx}V${ct}`}
          fill="none"
          stroke={EDGE}
          strokeWidth={2}
          strokeLinejoin="round"
          opacity={faded ? 0.1 : 0.9}
        />,
      );
    });
  });

  // партнёры
  layout.partnerPairs.forEach(([a, b]) => {
    const pa = layout.pos[a], pb = layout.pos[b];
    if (!pa || !pb) return;
    const [l, r] = pa.x <= pb.x ? [pa, pb] : [pb, pa];
    const faded = lineage ? !(lineage.has(a) && lineage.has(b)) : false;
    const gap = r.x - (l.x + NODE_W);
    if (Math.abs(l.y - r.y) < 1 && gap < NODE_W) {
      const mx = R((l.x + NODE_W + gap / 2) * s);
      const my = plusY(l.y);
      const h = Math.max(4, R(5 * s));
      paths.push(
        <path key={`pl-${a}-${b}`} d={`M${mx - h} ${my}H${mx + h}M${mx} ${my - h}V${my + h}`} stroke={EDGE} strokeWidth={2} opacity={faded ? 0.15 : 1} />,
      );
    } else if (Math.abs(l.y - r.y) < 1) {
      const y1 = R((l.y + NODE_H + 5) * s);
      paths.push(
        <path
          key={`pl-${a}-${b}`}
          d={`M${R((l.x + NODE_W / 2) * s)} ${R((l.y + NODE_H) * s)}V${y1}H${R((r.x + NODE_W / 2) * s)}V${R((r.y + NODE_H) * s)}`}
          fill="none"
          stroke={EDGE}
          strokeWidth={2}
          strokeDasharray="4 4"
          opacity={faded ? 0.12 : 0.7}
        />,
      );
    } else {
      const x1 = R((l.x + NODE_W) * s);
      const x2 = R(r.x * s);
      const y1 = R((l.y + NODE_H / 2) * s);
      const y2 = R((r.y + NODE_H / 2) * s);
      const midX = R((x1 + x2) / 2);
      paths.push(
        <path key={`pl-${a}-${b}`} d={`M${x1} ${y1}H${midX}V${y2}H${x2}`} fill="none" stroke={EDGE} strokeWidth={2} opacity={faded ? 0.12 : 0.8} />,
      );
      paths.push(
        <path key={`plus-${a}-${b}`} d={`M${midX - 4 * s} ${y2}H${midX + 4 * s}M${midX} ${y2 - 4 * s}V${y2 + 4 * s}`} stroke={EDGE} strokeWidth={2} opacity={faded ? 0.12 : 1} />,
      );
    }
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
                boxShadow: sel ? `0 0 0 ${Math.max(2, R(2 * s))}px #fff, 0 0 ${R(18 * s)}px ${R(4 * s)}px rgba(255,90,85,.85)` : "none",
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

  const lineage = useMemo(() => (selectedId ? lineageOf(state.characters, selectedId) : null), [state.characters, selectedId]);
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
