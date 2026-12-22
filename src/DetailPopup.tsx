import { useLayoutEffect, useRef, useState } from "react";
import { LABEL_H, NODE_W, type Layout } from "./layout";
import type { AppState, Character } from "./types";
import { compText, fullName, normColor, speciesLabel } from "./utils";
import { getInbreedingReport, getRelativeGroups } from "./kinship";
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

  const relativeGroups = getRelativeGroups(state.characters, c.id);
  const relativeCount = relativeGroups.reduce((total, group) => total + group.entries.length, 0);
  const inbreeding = getInbreedingReport(state.characters, c);
  const years =
    c.birthYear != null || c.deathYear != null
      ? `${c.birthYear ?? "?"} Г – ${c.deathYear != null ? c.deathYear + " Г" : "НАСТОЯЩЕЕ ВРЕМЯ"}`
      : "";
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

      <div className="mt-4 border-t border-[#454545] pt-3">
        <div className="mb-2 text-[16px] font-bold uppercase">Родственное смешение</div>
        {!inbreeding.available ? (
          <div className="text-[12px] leading-snug text-[#a9a5a4]">
            Для расчёта нужны два указанных родителя. Отсутствующие или неизвестные ветви не считаются доказательством отсутствия родства.
          </div>
        ) : (
          <div className="space-y-1 text-[12px] uppercase leading-snug">
            <div>Родство родителей: <b>{inbreeding.relationshipPercent.toFixed(2)}%</b></div>
            <div>Инбридинговый коэффициент потомка: <b>{inbreeding.inbreedingPercent.toFixed(2)}%</b></div>
            <div>Новая кровь: <b className="text-[#a6e3bd]">{inbreeding.newBloodPercent.toFixed(2)}%</b></div>
            <div className="mt-1 border-l-2 pl-2" style={{ borderColor: inbreeding.severity === "critical" ? "#ff7770" : inbreeding.severity === "high" ? "#e6a36f" : inbreeding.severity === "moderate" ? "#e6c27a" : inbreeding.severity === "low" ? "#a7c7a8" : "#777" }}>
              Дебафф инцеста: <b>{inbreeding.severityLabel}</b> · {inbreeding.inbreedingPercent.toFixed(2)}%
            </div>
            {inbreeding.commonAncestors.length > 0 && (
              <div className="pt-1 text-[#a9a5a4]">
                Общие предки родителей: {inbreeding.commonAncestors.map((ancestor, i) => (
                  <span key={ancestor.id}>
                    {i > 0 ? ", " : ""}
                    <button className="underline decoration-[#777] underline-offset-2 hover:text-[#ff9b97]" onClick={() => cb.onJump(ancestor.id)}>{fullName(ancestor)}</button>
                  </span>
                ))}
              </div>
            )}
            {inbreeding.commonAncestors.length === 0 && <div className="text-[#8fbd9e]">Общие известные предки не обнаружены.</div>}
          </div>
        )}
      </div>

      <div className="mt-4 border-t border-[#454545] pt-3">
        <div className="mb-2 text-[16px] font-bold uppercase">Родственники ({relativeCount})</div>
        {relativeGroups.length ? (
          <div className="space-y-3">
            {relativeGroups.map((group) => (
              <div key={group.key}>
                <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#aaa]">{group.title} · {group.entries.length}</div>
                <div className="space-y-1 text-[12px] uppercase leading-snug">
                  {group.entries.map((entry) => (
                    <div key={entry.character.id} className="flex flex-wrap items-baseline gap-x-1">
                      <button className="text-left underline decoration-[#777] underline-offset-2 hover:text-[#ff9b97]" onClick={() => cb.onJump(entry.character.id)}>{fullName(entry.character)}</button>
                      <span className="text-[#8f8b8a]">— {entry.labels.join("; ")}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-[12px] text-[#888]">Связанные персонажи пока не указаны.</div>
        )}
      </div>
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

