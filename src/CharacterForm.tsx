import { useState } from "react";
import { BLOOD_LEVELS } from "./data";
import type { AppState, CharDraft, Component, Sentiment, SocialRelationType } from "./types";
import { bloodColorForLevel, descendantsOf, fullName, normColor, plateBackground, primarySpeciesId, spectrumTones, textOn, uid } from "./utils";
import { Field, NumberInput, Section } from "./ui";

type Set = (patch: Partial<CharDraft>) => void;

export function PlatePreview({ d, name }: { d: CharDraft; name?: string }) {
  return (
    <div
      className="flex h-[34px] items-center px-2 text-[15px] font-bold uppercase"
      style={{ background: plateBackground(d), color: textOn(d.color) }}
    >
      {name || d.name || "Имя"}
    </div>
  );
}

const yearVal = (v?: number) => (typeof v === "number" ? v : "");
const yearParse = (s: string) => (s.trim() === "" || isNaN(Number(s)) ? undefined : Math.round(Number(s)));

export function IdentityFields({ d, set }: { d: CharDraft; set: Set }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
      <Section>Личные данные</Section>
      <Field label="Имя *">
        <input className="inp" value={d.name} maxLength={40} placeholder="Видно на древе" onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field label="Фамилия (только в карточке)">
        <input className="inp" value={d.surname} maxLength={60} onChange={(e) => set({ surname: e.target.value })} />
      </Field>
      <Field label="Год рождения">
        <input className="inp" type="number" value={yearVal(d.birthYear)} onChange={(e) => set({ birthYear: yearParse(e.target.value) })} />
      </Field>
      <Field label="Год смерти">
        <input className="inp" type="number" value={yearVal(d.deathYear)} onChange={(e) => set({ deathYear: yearParse(e.target.value) })} />
      </Field>
    </div>
  );
}

export function RelationFields({
  d,
  set,
  state,
  selfId,
}: {
  d: CharDraft;
  set: Set;
  state: AppState;
  selfId?: string;
}) {
  const banned = new globalThis.Set<string>(selfId ? [selfId, ...descendantsOf(state.characters, selfId)] : []);
  const cand = state.characters.filter((c) => !banned.has(c.id));
  const opts = (excl: string[] = []) =>
    cand
      .filter((c) => !excl.includes(c.id))
      .map((c) => (
        <option key={c.id} value={c.id}>
          {fullName(c)}
        </option>
      ));
  const [p1 = "", p2 = ""] = d.parents;
  const setParents = (a: string, b: string) => set({ parents: [a, b].filter(Boolean).filter((x, i, arr) => arr.indexOf(x) === i) });
  const partnerCand = state.characters.filter((c) => c.id !== selfId && !d.partners.includes(c.id));
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
      <Section>Родственные связи</Section>
      <Field label="Первый родитель">
        <select className="inp" value={p1} onChange={(e) => setParents(e.target.value, p2)}>
          <option value="">— нет —</option>
          {opts([p2])}
        </select>
      </Field>
      <Field label="Второй родитель">
        <select className="inp" value={p2} onChange={(e) => setParents(p1, e.target.value)}>
          <option value="">— нет —</option>
          {opts([p1])}
        </select>
      </Field>
      <Field label="Партнёры (отображаются рядом со знаком «+»)" className="sm:col-span-2">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {d.partners.map((id) => {
            const c = state.characters.find((x) => x.id === id);
            return (
              <span key={id} className="flex items-center gap-1 border border-[#6a6a6a] bg-[#3a3a3a] px-2 py-0.5 text-[12px] uppercase">
                {c ? fullName(c) : id}
                <button className="text-[#ff9b97]" onClick={() => set({ partners: d.partners.filter((x) => x !== id) })}>
                  ×
                </button>
              </span>
            );
          })}
          {!d.partners.length && <span className="text-[12px] text-[#8d8a89]">Партнёры не указаны</span>}
        </div>
        <select
          className="inp"
          value=""
          onChange={(e) => e.target.value && set({ partners: [...d.partners, e.target.value] })}
        >
          <option value="">＋ добавить партнёра…</option>
          {partnerCand.map((c) => (
            <option key={c.id} value={c.id}>
              {fullName(c)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Приёмные, сводные и социальные связи" className="sm:col-span-2">
        <SocialRelationEditor d={d} set={set} state={state} selfId={selfId} />
      </Field>
    </div>
  );
}

const SOCIAL_OPTIONS: { value: SocialRelationType; label: string }[] = [
  { value: "adoptive-parent", label: "Приёмный родитель персонажа" },
  { value: "adopted-child", label: "Приёмный ребёнок персонажа" },
  { value: "step-parent", label: "Отчим / мачеха персонажа" },
  { value: "step-child", label: "Пасынок / падчерица персонажа" },
  { value: "guardian", label: "Опекун персонажа" },
  { value: "ward", label: "Подопечный персонажа" },
  { value: "godparent", label: "Крёстный / крёстная персонажа" },
  { value: "godchild", label: "Крестник / крестница персонажа" },
  { value: "milk-sibling", label: "Молочный брат / сестра" },
  { value: "named-sibling", label: "Названый брат / сестра" },
];

function SocialRelationEditor({ d, set, state, selfId }: { d: CharDraft; set: Set; state: AppState; selfId?: string }) {
  const [type, setType] = useState<SocialRelationType>("adoptive-parent");
  const [targetId, setTargetId] = useState("");
  const links = d.socialRelations || [];
  const candidates = state.characters.filter((c) => c.id !== selfId && !links.some((r) => r.characterId === c.id && r.type === type));
  const label = (id: string, relationType: SocialRelationType) => {
    const who = state.characters.find((c) => c.id === id);
    return `${who ? fullName(who) : id} — ${SOCIAL_OPTIONS.find((x) => x.value === relationType)?.label || "связь"}`;
  };
  return (
    <div className="space-y-2">
      {links.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {links.map((link, index) => (
            <span key={`${link.characterId}-${link.type}-${index}`} className="flex items-center gap-1 border border-[#6a6a6a] bg-[#3a3a3a] px-2 py-1 text-[11px] uppercase">
              {label(link.characterId, link.type)}
              <button className="text-[#ff9b97]" type="button" onClick={() => set({ socialRelations: links.filter((_, i) => i !== index) })}>×</button>
            </span>
          ))}
        </div>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <select className="inp" value={type} onChange={(e) => setType(e.target.value as SocialRelationType)}>
          {SOCIAL_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <select className="inp" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
          <option value="">Выберите персонажа…</option>
          {candidates.map((c) => <option key={c.id} value={c.id}>{fullName(c)}</option>)}
        </select>
        <button className="btn btn-sm" type="button" disabled={!targetId} onClick={() => { set({ socialRelations: [...links, { characterId: targetId, type }] }); setTargetId(""); }}>＋ Добавить</button>
      </div>
      <div className="text-[11px] leading-snug text-[#8d8a89]">Эти связи отображаются в карточках как социальные или некровные. Они не участвуют в расчёте инбридинга.</div>
    </div>
  );
}

export function StatsFields({ d, set, state }: { d: CharDraft; set: Set; state: AppState }) {
  const total = d.comp.reduce((n, c) => n + (Number(c.percent) || 0), 0);
  const setComp = (i: number, patch: Partial<Component>) =>
    set({ comp: d.comp.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const mainSp = state.species.find((s) => s.id === primarySpeciesId(d)) || state.species[0];
  const catalog = state.species
    .filter((s) => d.comp.some((c) => c.speciesId === s.id))
    .flatMap((s) => s.facts.filter((f) => f.text).map((f) => ({ ...f, sp: s })));
  const addFact = (id: string) => {
    const f = catalog.find((x) => x.id === id);
    if (!f) return;
    set({ facts: [...d.facts, { id: f.id, text: f.text, sentiment: f.sentiment, source: f.sp.single.toUpperCase() }] });
  };

  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
      <Section>Вид / кровь (состав)</Section>
      <div className="sm:col-span-2">
        {d.comp.map((c, i) => {
          const sp = state.species.find((s) => s.id === c.speciesId);
          return (
            <div key={i} className="mb-2 grid grid-cols-[1fr_1fr_70px_auto] items-center gap-2">
              <select className="inp" value={c.speciesId} onChange={(e) => setComp(i, { speciesId: e.target.value, race: "" })}>
                {state.species.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select className="inp" value={c.race} onChange={(e) => setComp(i, { race: e.target.value })}>
                <option value="">— без расы —</option>
                {(sp?.races || []).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <NumberInput value={c.percent} onChange={(n) => setComp(i, { percent: n })} />
              <button className="btn btn-sm btn-danger" disabled={d.comp.length < 2} onClick={() => set({ comp: d.comp.filter((_, k) => k !== i) })}>
                ×
              </button>
            </div>
          );
        })}
        <div className="flex items-center justify-between">
          <button
            className="btn btn-sm"
            onClick={() => set({ comp: [...d.comp, { speciesId: state.species[0].id, race: "", percent: 10 }] })}
          >
            ＋ Добавить компонент (химера)
          </button>
          <span className={`text-[12px] ${total === 100 ? "text-[#9fd8b4]" : "text-[#e6c27a]"}`}>
            Сумма: {total}% {total !== 100 && "(будет приведена к 100%)"}
          </span>
        </div>
      </div>
      <Field label="Насыщенность крови">
        <select className="inp" value={d.blood} onChange={(e) => set({ blood: e.target.value })}>
          {BLOOD_LEVELS.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </Field>

      <Section>Цвет крови</Section>
      <Field label="Основной цвет">
        <input className="inp" type="color" value={normColor(d.color)} onChange={(e) => set({ color: e.target.value })} />
      </Field>
      <Field label={`Спектр градации ${d.blood} · выбрать оттенок`}>
        <div className="flex flex-wrap gap-1.5">
          {spectrumTones(bloodColorForLevel(mainSp, d.blood)).map((tone) => (
            <button key={tone} type="button" className="h-6 w-6 border border-white/40" title={tone} style={{ background: tone, outline: d.color.toLowerCase() === tone.toLowerCase() ? "2px solid white" : "none", outlineOffset: 1 }} onClick={() => set({ color: tone, color2: d.gradient ? d.color2 : tone })} />
          ))}
        </div>
        <button type="button" className="mt-1 text-[10px] uppercase text-[#d9aaa6] hover:text-white" onClick={() => set({ color: bloodColorForLevel(mainSp, d.blood), color2: bloodColorForLevel(mainSp, d.blood) })}>Применить базовый цвет градации {d.blood}</button>
      </Field>
      <Field label="Второй цвет (для градиента)">
        <input className="inp" type="color" value={normColor(d.color2, d.color)} onChange={(e) => set({ color2: e.target.value })} />
      </Field>
      <label className="flex items-center gap-2 text-[13px] uppercase">
        <input type="checkbox" checked={d.gradient} onChange={(e) => set({ gradient: e.target.checked })} /> Градиент
      </label>
      <div className="sm:col-span-1">
        <PlatePreview d={d} />
      </div>

      <Section>Консистенция</Section>
      <Field label={`Вязкость: ${d.viscosity}/10`}>
        <input className="inp !p-0" type="range" min={0} max={10} value={d.viscosity} onChange={(e) => set({ viscosity: Number(e.target.value) })} />
      </Field>
      <Field label={`Токсичность: ${d.toxicity}/10`}>
        <input className="inp !p-0" type="range" min={0} max={10} value={d.toxicity} onChange={(e) => set({ toxicity: Number(e.target.value) })} />
      </Field>
      <Field label="Запах" className="sm:col-span-2">
        <input className="inp" list="scent-list" value={d.scent} onChange={(e) => set({ scent: e.target.value })} />
        <datalist id="scent-list">
          {mainSp.scents.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </Field>

      <Section>Факты крови</Section>
      <div className="sm:col-span-2">
        {d.facts.map((f, i) => (
          <div key={f.id + i} className="mb-2 grid grid-cols-[1fr_130px_auto] gap-2">
            <input
              className="inp"
              value={f.text}
              placeholder="Особенность"
              onChange={(e) => set({ facts: d.facts.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })}
            />
            <select
              className="inp"
              value={f.sentiment}
              onChange={(e) => set({ facts: d.facts.map((x, k) => (k === i ? { ...x, sentiment: e.target.value as Sentiment } : x)) })}
            >
              <option value="positive">Положит.</option>
              <option value="neutral">Нейтрал.</option>
              <option value="negative">Негатив.</option>
            </select>
            <button className="btn btn-sm btn-danger" onClick={() => set({ facts: d.facts.filter((_, k) => k !== i) })}>
              ×
            </button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <select className="inp !w-auto flex-1" value="" onChange={(e) => addFact(e.target.value)}>
            <option value="">＋ из справочника вида…</option>
            {catalog.map((f) => (
              <option key={f.id} value={f.id}>
                {f.text.slice(0, 60)} ({f.sp.single})
              </option>
            ))}
          </select>
          <button
            className="btn btn-sm"
            onClick={() => set({ facts: [...d.facts, { id: uid("cf"), text: "", sentiment: "neutral" }] })}
          >
            ＋ Свой факт
          </button>
        </div>
      </div>
    </div>
  );
}

export function NotesField({ d, set }: { d: CharDraft; set: Set }) {
  return (
    <div className="mt-3">
      <Field label="Заметки">
        <textarea className="inp" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </div>
  );
}

export function emptyDraft(state: AppState, speciesId?: string): CharDraft {
  const sp = state.species.find((s) => s.id === speciesId) || state.species[0];
  return {
    name: "",
    surname: "",
    comp: [{ speciesId: sp.id, race: sp.races[0] || "", percent: 100 }],
    blood: "RE+",
    color: bloodColorForLevel(sp, "RE+"),
    color2: bloodColorForLevel(sp, "RE+"),
    gradient: false,
    viscosity: sp.viscosity,
    toxicity: sp.toxicity,
    scent: sp.scents[0] || "",
    facts: [],
    condition: "Здоров",
    parents: [],
    partners: [],
    socialRelations: [],
    notes: "",
    geneticNote: "",
  };
}
