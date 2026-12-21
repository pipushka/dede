import { useLayoutEffect, useRef, useState } from "react";
import { LABEL_H, NODE_W, type Layout } from "./layout";
import type { AppState, Character } from "./types";
import { compText, fullName, normColor, speciesLabel } from "./utils";
import type { View } from "./TreeCanvas";

interface Props {
  state: AppState;
  char: Character;
  layout: Layout;
  view: View;
  box: { w: number; h: number };
  onClose: () => void;
  onAddPartner: (id: string) => void;
  onAddChild: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onJump: (id: string) => void;
}

const sentColor = { positive: "#a6e3bd", neutral: "#ffffff", negative: "#ff9b97" } as const;
const POP_W = 400;

export default function DetailPopup({ state, char: c, layout, view, box, ...cb }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(420);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && Math.abs(el.offsetHeight - h) > 1) setH(el.offsetHeight);
  });

  const p = layout.pos[c.id];
  if (!p) return null;
  const nl = p.x * view.s + view.x;
  const nr = nl + NODE_W * view.s;
  const ny = (p.y + LABEL_H + 17) * view.s + view.y;
  const w = Math.min(POP_W, box.w - 24);
  let left = nl - w - 20;
  if (left < 12) left = nr + 20;
  if (left + w > box.w - 12) left = clamp(box.w - w - 12, 12, box.w);
  const top = clamp(ny - h + 70, 12, Math.max(12, box.h - h - 12));

  const byId = (id: string) => state.characters.find((x) => x.id === id);
  const parents = c.parents.map(byId).filter(Boolean) as Character[];
  const partners = c.partners.map(byId).filter(Boolean) as Character[];
  const children = state.characters.filter((x) => x.parents.includes(c.id));
  const years =
    c.birthYear != null || c.deathYear != null
      ? `${c.birthYear ?? "?"} Г – ${c.deathYear != null ? c.deathYear + " Г" : "НАСТОЯЩЕЕ ВРЕМЯ"}`
      : "";
  const Links = ({ list }: { list: Character[] }) => (
    <>
      {list.map((x, i) => (
        <span key={x.id}>
          {i > 0 && ", "}
          <button className="underline decoration-[#777] underline-offset-2 hover:text-[#ff9b97]" onClick={() => cb.onJump(x.id)}>
            {fullName(x)}
          </button>
        </span>
      ))}
    </>
  );

  return (
    <div
      ref={ref}
      className="scroll-thin absolute z-30 overflow-y-auto border-2 border-white bg-[#151515] p-4 text-white shadow-[0_10px_40px_rgba(0,0,0,.6)]"
      style={{ left, top, width: w, maxHeight: box.h - 24 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-[30px] font-bold uppercase leading-[1.05]">{fullName(c)}</div>
        <button className="text-[18px] leading-none text-[#999] hover:text-white" onClick={cb.onClose} aria-label="Закрыть">
          ✕
        </button>
      </div>
      <div className="mt-2 text-[14px] font-medium uppercase leading-snug">
        {speciesLabel(c, state.species)} {c.blood} | {compText(c, state.species)}
      </div>
      <div className="mt-1 flex items-center gap-2 text-[14px] uppercase">
        Цвет крови:{" "}
        <span className="font-medium">
          {normColor(c.color)}
          {c.gradient ? ` → ${normColor(c.color2)}` : ""}
        </span>
        <span
          className="inline-block h-[14px] w-[44px] border border-white/40"
          style={{ background: c.gradient ? `linear-gradient(90deg, ${c.color}, ${c.color2})` : c.color }}
        />
      </div>
      {years && <div className="mt-3 text-[14px] font-medium uppercase">{years}</div>}
      {c.condition === "Ослаблен" && <div className="mt-1 text-[13px] uppercase text-[#e6c27a]">Состояние: ослаблен</div>}

      <div className="mt-3 text-[16px] font-bold uppercase">Факты крови:</div>
      <div className="text-[13px] uppercase leading-snug">
        {c.facts.length ? (
          c.facts.map((f) => (
            <div key={f.id} style={{ color: sentColor[f.sentiment] }}>
              – {f.text}
              {f.source ? ` (${f.source})` : ""}
            </div>
          ))
        ) : (
          <div className="text-[#888]">– особых фактов нет</div>
        )}
      </div>
      {c.geneticNote && <div className="mt-2 border-l-2 border-[#e6c27a] pl-2 text-[12px] uppercase text-[#e6c27a]">{c.geneticNote}</div>}

      <div className="mt-3 text-[16px] font-bold uppercase">Консистенция:</div>
      <div className="text-[13px] uppercase leading-snug">
        <div>
          Вязкость: {c.viscosity}/10 {c.gradient && <span className="text-[#aaa]">· градиент</span>}
        </div>
        <div>Токсичность: {c.toxicity}/10</div>
        <div>Запах: {c.scent || "—"}</div>
      </div>

      {(parents.length > 0 || partners.length > 0 || children.length > 0) && (
        <div className="mt-3 space-y-0.5 text-[13px] uppercase leading-snug">
          {parents.length > 0 && (
            <div>
              <span className="text-[#999]">Родители:</span> <Links list={parents} />
            </div>
          )}
          {partners.length > 0 && (
            <div>
              <span className="text-[#999]">Партнёры:</span> <Links list={partners} />
            </div>
          )}
          {children.length > 0 && (
            <div>
              <span className="text-[#999]">Потомки:</span> <Links list={children} />
            </div>
          )}
        </div>
      )}
      {c.notes && <div className="mt-3 whitespace-pre-wrap text-[13px] leading-snug text-[#cfcac9]">{c.notes}</div>}

      <div className="mt-5 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[15px] font-bold uppercase">
        <button className="hover:text-[#ff9b97]" onClick={() => cb.onAddPartner(c.id)}>
          Добавить партнёра
        </button>
        <span className="text-[#777]">|</span>
        <button className="hover:text-[#ff9b97]" onClick={() => cb.onAddChild(c.id)}>
          Добавить ребёнка
        </button>
      </div>
      <div className="mt-2 flex justify-center gap-4 text-[12px] uppercase text-[#9a9a9a]">
        <button className="hover:text-white" onClick={() => cb.onEdit(c.id)}>
          Изменить
        </button>
        <button className="hover:text-[#ff9b97]" onClick={() => cb.onDelete(c.id)}>
          Удалить
        </button>
      </div>
    </div>
  );
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

