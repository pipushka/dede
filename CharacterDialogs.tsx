import { useMemo, useState } from "react";
import { BLOOD_LEVELS } from "./data";
import { rollCharacter } from "./genetics";
import type { AppState, CharDraft, Character } from "./types";
import { compText, normalizeComp, speciesLabel } from "./utils";
import { IdentityFields, NotesField, PlatePreview, RelationFields, StatsFields, emptyDraft } from "./CharacterForm";
import { Field, Modal, Section } from "./ui";

const finalize = (d: CharDraft): CharDraft => ({
  ...d,
  name: d.name.trim(),
  surname: d.surname.trim(),
  comp: normalizeComp(d.comp),
  facts: d.facts.filter((f) => f.text.trim()).map((f) => ({ ...f, text: f.text.trim() })),
  parents: d.parents.slice(0, 2),
});

const sentColor = { positive: "#9fd8b4", neutral: "#d9d5d4", negative: "#ff9b97" } as const;

export function CreateDialog({
  state,
  init,
  onCreate,
  onClose,
}: {
  state: AppState;
  init: { parents?: string[]; partners?: string[] };
  onCreate: (d: CharDraft) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"random" | "manual">("random");
  const [d, setD] = useState<CharDraft>(() => ({
    ...emptyDraft(state),
    parents: init.parents || [],
    partners: init.partners || [],
  }));
  const [base, setBase] = useState({ speciesId: state.species[0].id, race: "__any__", blood: "auto" });
  const [seed, setSeed] = useState(0);
  const [error, setError] = useState("");
  const set = (patch: Partial<CharDraft>) => setD((p) => ({ ...p, ...patch }));

  const parentChars = d.parents.map((id) => state.characters.find((c) => c.id === id)).filter(Boolean) as Character[];
  const hasParents = parentChars.length > 0;
  const parentKey = d.parents.join(",");

  const rolled = useMemo(
    () =>
      rollCharacter(state, { parents: parentChars, speciesId: base.speciesId, race: base.race, blood: base.blood }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parentKey, base.speciesId, base.race, base.blood, seed, state.species, state.pairRules],
  );
  const speciesObj = state.species.find((s) => s.id === base.speciesId) || state.species[0];

  const switchMode = (m: "random" | "manual") => {
    if (m === "manual" && mode === "random") setD((p) => ({ ...p, ...rolled }));
    setMode(m);
  };

  const submit = () => {
    if (!d.name.trim()) return setError("Укажите имя персонажа");
    const draft = mode === "random" ? { ...d, ...rolled, birthYear: d.birthYear ?? rolled.birthYear } : d;
    onCreate(finalize(draft));
  };

  const preview: Character = { ...d, ...rolled, id: "preview" };

  return (
    <Modal
      wide
      kicker={init.parents?.length ? "Новый потомок" : init.partners?.length ? "Новый партнёр" : "Новая запись в древе"}
      title="Создать персонажа"
      onClose={onClose}
      footer={
        <>
          <span className="text-[12px] text-[#ff9b97]">{error}</span>
          <div className="flex gap-2">
            <button className="btn" onClick={onClose}>
              Отмена
            </button>
            <button className="btn btn-primary" onClick={submit}>
              Создать
            </button>
          </div>
        </>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-2">
        {(
          [
            ["random", "Рандом по параметрам"],
            ["manual", "Самостоятельная настройка"],
          ] as const
        ).map(([m, label]) => (
          <button
            key={m}
            onClick={() => switchMode(m)}
            className={`border px-3 py-2.5 text-[13px] font-bold uppercase tracking-wider ${
              mode === m ? "border-[#ff6f69] bg-[#4a3333] text-white" : "border-[#5f5f5f] bg-[#363636] text-[#b3afae]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <IdentityFields d={d} set={set} />
      <RelationFields d={d} set={set} state={state} />

      {mode === "random" ? (
        <div className="mt-1 grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          <Section>Основные параметры</Section>
          {hasParents ? (
            <div className="border-l-2 border-[#ff6f69] bg-[#3a3232] px-3 py-2 text-[13px] leading-snug sm:col-span-2">
              Кровь потомка <b>смешивается из крови родителей</b> по шансам совместимости, заданным в инструментарии (виды,
              правила смешения). Цвет, насыщенность, вязкость, токсичность и факты тоже наследуются с рандомом.
            </div>
          ) : (
            <>
              <Field label="Вид / кровь">
                <select
                  className="inp"
                  value={base.speciesId}
                  onChange={(e) => setBase({ ...base, speciesId: e.target.value, race: "__any__" })}
                >
                  {state.species.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Раса">
                <select className="inp" value={base.race} onChange={(e) => setBase({ ...base, race: e.target.value })}>
                  <option value="__any__">Случайная</option>
                  {speciesObj.races.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </Field>
              <Field label="Насыщенность крови">
                <select className="inp" value={base.blood} onChange={(e) => setBase({ ...base, blood: e.target.value })}>
                  <option value="auto">Случайно по шансам вида</option>
                  {BLOOD_LEVELS.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </Field>
            </>
          )}

          <Section>Результат расчёта</Section>
          <div className="border border-[#666] bg-[#232323] p-3 sm:col-span-2">
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="text-[12px] uppercase text-[#cfcac9]">
                {speciesLabel(preview, state.species)} {rolled.blood} | {compText(preview, state.species)}
              </div>
              <button className="btn btn-sm" onClick={() => setSeed((s) => s + 1)}>
                🎲 Перебросить
              </button>
            </div>
            <PlatePreview d={{ ...d, ...rolled }} name={d.name} />
            <div className="mt-2 grid grid-cols-3 gap-2 text-[12px] uppercase text-[#cfcac9]">
              <span>Вязкость: {rolled.viscosity}/10</span>
              <span>Токсичность: {rolled.toxicity}/10</span>
              <span>Запах: {rolled.scent || "—"}</span>
            </div>
            <div className="mt-2 text-[12px] uppercase">
              {rolled.facts.length ? (
                rolled.facts.map((f) => (
                  <div key={f.id} style={{ color: sentColor[f.sentiment] }}>
                    – {f.text} {f.source && `(${f.source})`}
                  </div>
                ))
              ) : (
                <span className="text-[#8d8a89]">Особых фактов не выпало</span>
              )}
            </div>
            {(rolled.geneticNote || rolled.condition === "Ослаблен") && (
              <div className="mt-2 border-l-2 border-[#e6c27a] pl-2 text-[12px] text-[#e6c27a]">
                {rolled.condition === "Ослаблен" && "ОСЛАБЛЕН. "}
                {rolled.geneticNote}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-1">
          <div className="mb-2 mt-3 flex items-center justify-between border-b border-[#4e4e4e] pb-1">
            <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#d6a3a0]">Ручная настройка</span>
            <button className="btn btn-sm" onClick={() => setD((p) => ({ ...p, ...rolled }))}>
              Подставить расчёт
            </button>
          </div>
          <StatsFields d={d} set={set} state={state} />
        </div>
      )}
      <NotesField d={d} set={set} />
    </Modal>
  );
}

export function EditDialog({
  state,
  char,
  onSave,
  onClose,
}: {
  state: AppState;
  char: Character;
  onSave: (d: CharDraft) => void;
  onClose: () => void;
}) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, ...rest } = char;
  const [d, setD] = useState<CharDraft>({ ...rest, comp: rest.comp.map((c) => ({ ...c })), facts: rest.facts.map((f) => ({ ...f })) });
  const [error, setError] = useState("");
  const set = (patch: Partial<CharDraft>) => setD((p) => ({ ...p, ...patch }));
  return (
    <Modal
      wide
      kicker={`Редактирование · ${id}`}
      title={d.name || "Персонаж"}
      onClose={onClose}
      footer={
        <>
          <span className="text-[12px] text-[#ff9b97]">{error}</span>
          <div className="flex gap-2">
            <button className="btn" onClick={onClose}>
              Отмена
            </button>
            <button
              className="btn btn-primary"
              onClick={() => (d.name.trim() ? onSave(finalize(d)) : setError("Укажите имя"))}
            >
              Сохранить
            </button>
          </div>
        </>
      }
    >
      <IdentityFields d={d} set={set} />
      <RelationFields d={d} set={set} state={state} selfId={id} />
      <StatsFields d={d} set={set} state={state} />
      <NotesField d={d} set={set} />
      <div className="mt-3 border-l-2 border-[#ff6f69] bg-[#3a3232] px-3 py-2 text-[12px] leading-snug">
        Ручное редактирование не меняет других персонажей. Генетические расчёты применяются только при создании потомка.
      </div>
    </Modal>
  );
}
