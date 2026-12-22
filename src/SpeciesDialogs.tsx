import { useState } from "react";
import { BLOOD_LEVELS, makeSpecies } from "./data";
import { getPairRule } from "./genetics";
import type { AppState, Fact, PairRule, Sentiment, Species } from "./types";
import { bloodColorForLevel, clamp, normColor, pairKey, spectrumTones, uid } from "./utils";
import { Field, Modal, NumberInput, Section } from "./ui";

function FactRows({ facts, onChange, hint }: { facts: Fact[]; onChange: (f: Fact[]) => void; hint: string }) {
  const upd = (i: number, p: Partial<Fact>) => onChange(facts.map((f, k) => (k === i ? { ...f, ...p } : f)));
  return (
    <div className="sm:col-span-2">
      <div className="mb-2 text-[12px] leading-snug text-[#a9a5a4]">{hint}</div>
      {facts.map((f, i) => (
        <div key={f.id} className="mb-2 grid grid-cols-[1fr_120px_70px_auto] gap-2">
          <input className="inp" value={f.text} placeholder="Текст особенности" onChange={(e) => upd(i, { text: e.target.value })} />
          <select className="inp" value={f.sentiment} onChange={(e) => upd(i, { sentiment: e.target.value as Sentiment })}>
            <option value="positive">Положит.</option>
            <option value="neutral">Нейтрал.</option>
            <option value="negative">Негатив.</option>
          </select>
          <input
            className="inp"
            type="number"
            min={0}
            max={100}
            title="Шанс, %"
            value={f.chance}
            onChange={(e) => upd(i, { chance: clamp(Number(e.target.value) || 0, 0, 100) })}
          />
          <button className="btn btn-sm btn-danger" onClick={() => onChange(facts.filter((_, k) => k !== i))}>
            ×
          </button>
        </div>
      ))}
      <button className="btn btn-sm" onClick={() => onChange([...facts, { id: uid("f"), text: "", sentiment: "neutral", chance: 30 }])}>
        ＋ Добавить факт
      </button>
      <span className="ml-2 text-[11px] text-[#8d8a89]">шанс — справа от типа, %</span>
    </div>
  );
}

export function SpeciesDialog({
  species,
  index,
  onSave,
  onClose,
}: {
  species: Species;
  index: number;
  onSave: (s: Species) => void;
  onClose: () => void;
}) {
  const [s, setS] = useState<Species>({ ...species, bloodFreq: { ...species.bloodFreq }, facts: species.facts.map((f) => ({ ...f })) });
  const [racesText, setRacesText] = useState(() => species.races.join("\n"));
  const [scentsText, setScentsText] = useState(() => species.scents.join("\n"));
  const set = (p: Partial<Species>) => setS((x) => ({ ...x, ...p }));
  // Не преобразуем текст при каждом нажатии клавиши: иначе завершающий перенос строки
  // сразу удаляется из controlled textarea и курсор перескакивает назад.
  const lines = (v: string) => v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const freqTotal = BLOOD_LEVELS.reduce((n, b) => n + (Number(s.bloodFreq[b]) || 0), 0);
  const baseColors = {
    R: normColor(s.bloodBaseColors?.R, s.bloodColor),
    RE: normColor(s.bloodBaseColors?.RE, s.bloodColor),
    E: normColor(s.bloodBaseColors?.E, s.bloodColor),
  };
  const palette = spectrumTones(s.bloodColor);
  const setBaseColor = (key: "R" | "RE" | "E", color: string) => set({ bloodBaseColors: { ...baseColors, [key]: color } });
  const setSpectrumColor = (color: string) => set({ bloodColor: color, bloodBaseColors: { R: color, RE: color, E: color } });
  const speciesWithBases = { ...s, bloodBaseColors: baseColors };
  return (
    <Modal
      wide
      kicker="Справочник видов · золотой стандарт"
      title={s.name || "Вид"}
      onClose={onClose}
      footer={
        <>
          <button
            className="btn btn-danger"
            onClick={() => {
              if (confirm("Вернуть параметры вида к исходным (факты сохранятся)?")) {
                const d = makeSpecies(index);
                setS({ ...d, id: s.id, name: s.name, single: s.single, races: lines(racesText), facts: s.facts });
                // Поле рас сохраняется при сбросе остальных параметров вида.
                // Оставляем его исходный текст, включая незавершённый перенос строки.
                setScentsText(d.scents.join("\n"));
              }
            }}
          >
            Сбросить
          </button>
          <div className="flex gap-2">
            <button className="btn" onClick={onClose}>
              Отмена
            </button>
            <button
              className="btn btn-primary"
              onClick={() =>
                onSave({
                  ...s,
                  name: s.name.trim() || "Без названия",
                  single: s.single.trim() || s.name.trim(),
                  races: lines(racesText),
                  scents: lines(scentsText),
                  facts: s.facts.filter((f) => f.text.trim()),
                })
              }
            >
              Сохранить вид
            </button>
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        <Section>Основное</Section>
        <Field label="Название (мн. число, для списка)">
          <input className="inp" value={s.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Название (ед. число, над именем)">
          <input className="inp" value={s.single} onChange={(e) => set({ single: e.target.value })} />
        </Field>
        <Field label="Цвет строки в списке">
          <input className="inp" type="color" value={normColor(s.color)} onChange={(e) => set({ color: e.target.value })} />
        </Field>
        <Field label="Основной тон спектра крови">
          <input className="inp" type="color" value={normColor(s.bloodColor)} onChange={(e) => setSpectrumColor(e.target.value)} />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {palette.map((tone) => (
              <button key={tone} type="button" title={tone} className="h-6 flex-1 min-w-[22px] border border-white/30" style={{ background: tone, outline: s.bloodColor.toLowerCase() === tone.toLowerCase() ? "2px solid white" : "none", outlineOffset: 1 }} onClick={() => setSpectrumColor(tone)} />
            ))}
          </div>
          <div className="mt-1 text-[10px] leading-snug text-[#8d8a89]">Палитра одного выбранного спектра: от тёмного оттенка к светлому. Три базовые градации ниже можно настраивать отдельно.</div>
        </Field>
        <div className="sm:col-span-2 border border-[#5b5b5b] bg-[#2b2b2b] p-3">
          <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-[#d6a3a0]">Базовые цвета градаций · знак «+» осветляет, «−» затемняет</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(["R", "RE", "E"] as const).map((grade) => (
              <div key={grade} className="space-y-2">
                <div className="text-[12px] font-bold uppercase">{grade}</div>
                <input className="inp" type="color" value={baseColors[grade]} onChange={(e) => setBaseColor(grade, e.target.value)} />
                <div className="flex flex-wrap gap-1">
                  {palette.map((tone) => (
                    <button key={tone} type="button" className="h-5 w-5 border border-white/25" title={`Выбрать ${tone}`} style={{ background: tone, outline: baseColors[grade].toLowerCase() === tone.toLowerCase() ? "2px solid white" : "none", outlineOffset: 1 }} onClick={() => setBaseColor(grade, tone)} />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1 text-[10px] uppercase">
                  <div className="border border-white/20 p-1"><span className="mb-1 block">{grade}−</span><div className="h-5" style={{ background: bloodColorForLevel(speciesWithBases, `${grade}-`) }} /></div>
                  <div className="border border-white/20 p-1"><span className="mb-1 block">{grade}+</span><div className="h-5" style={{ background: bloodColorForLevel(speciesWithBases, `${grade}+`) }} /></div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 text-[10px] leading-snug text-[#8d8a89]">Выбранный цвет — средняя точка градации. «+» автоматически сдвигает оттенок к более светлому, «−» — к более тёмному. Индивидуальный цвет персонажа можно дополнительно изменить в его карточке.</div>
        </div>
        <Field label="Расы внутри вида (каждая с новой строки)" className="sm:col-span-2">
          <textarea
            className="inp"
            rows={4}
            value={racesText}
            onChange={(e) => setRacesText(e.target.value)}
            placeholder={"Криксперы\nАлкаалиты"}
            spellCheck={false}
          />
        </Field>

        <Section>Насыщенность крови — частоты в случайном потомке</Section>
        {BLOOD_LEVELS.map((b) => (
          <Field key={b} label={`${b} · %`}>
            <NumberInput value={Number(s.bloodFreq[b]) || 0} onChange={(n) => set({ bloodFreq: { ...s.bloodFreq, [b]: n } })} />
          </Field>
        ))}
        <div className="text-[11px] text-[#a9a5a4] sm:col-span-2">Сумма: {freqTotal} (значения — веса, нормализуются автоматически)</div>

        <Section>Консистенция</Section>
        <label className="flex items-center gap-2 text-[13px] uppercase sm:col-span-2">
          <input type="checkbox" checked={s.viscosityEnabled} onChange={(e) => set({ viscosityEnabled: e.target.checked })} />
          Предрасположенность к вязкости (даёт градиенты)
        </label>
        <Field label={`Вязкость: ${s.viscosity}/10`}>
          <input className="inp !p-0" type="range" min={0} max={10} value={s.viscosity} onChange={(e) => set({ viscosity: Number(e.target.value) })} />
        </Field>
        <Field label={`Разброс вязкости: ±${s.viscosityRandom}`}>
          <input className="inp !p-0" type="range" min={0} max={10} value={s.viscosityRandom} onChange={(e) => set({ viscosityRandom: Number(e.target.value) })} />
        </Field>
        <Field label={`Токсичность: ${s.toxicity}/10`}>
          <input className="inp !p-0" type="range" min={0} max={10} value={s.toxicity} onChange={(e) => set({ toxicity: Number(e.target.value) })} />
        </Field>
        <Field label={`Разброс токсичности: ±${s.toxicityRandom}`}>
          <input className="inp !p-0" type="range" min={0} max={10} value={s.toxicityRandom} onChange={(e) => set({ toxicityRandom: Number(e.target.value) })} />
        </Field>
        <Field label={`Шанс градиента (при вязкости): ${s.gradientChance}%`}>
          <input className="inp !p-0" type="range" min={0} max={100} value={s.gradientChance} onChange={(e) => set({ gradientChance: Number(e.target.value) })} />
        </Field>
        <Field label={`Шанс смешать цвета родителей: ${s.colorBlendChance}%`}>
          <input className="inp !p-0" type="range" min={0} max={100} value={s.colorBlendChance} onChange={(e) => set({ colorBlendChance: Number(e.target.value) })} />
        </Field>
        <Field label={`Шанс смешения рас внутри вида: ${s.raceMixChance}%`}>
          <input className="inp !p-0" type="range" min={0} max={100} value={s.raceMixChance} onChange={(e) => set({ raceMixChance: Number(e.target.value) })} />
        </Field>
        <Field label="Варианты запаха (с новой строки)">
          <textarea
            className="inp"
            rows={4}
            value={scentsText}
            onChange={(e) => setScentsText(e.target.value)}
            placeholder={"Например, хвоя\nМокрый камень\nМеталл"}
            spellCheck={false}
          />
        </Field>

        <Section>Факты крови</Section>
        <FactRows
          facts={s.facts}
          onChange={(facts) => set({ facts })}
          hint="Заготовленные особенности вида. Могут выпасть персонажу при рандоме и передаются потомкам с указанным шансом."
        />
      </div>
    </Modal>
  );
}

export function PairDialog({
  state,
  startA,
  startB,
  onSave,
  onDelete,
  onClose,
}: {
  state: AppState;
  startA?: string;
  startB?: string;
  onSave: (r: PairRule) => void;
  onDelete: (key: string) => void;
  onClose: () => void;
}) {
  const sp = state.species;
  const initialA = startA || sp[0].id;
  const initialB = startB || sp.find((s) => s.id !== initialA)?.id || sp[0].id;
  const [a, setA] = useState(initialA);
  const [b, setB] = useState(initialB);
  const [rule, setRule] = useState<PairRule>(() => getPairRule(state, initialA, initialB));
  const load = (x: string, y: string) => {
    setA(x);
    setB(y);
    const r = getPairRule(state, x, y);
    setRule({ ...r, facts: r.facts.map((f) => ({ ...f })) });
  };
  const set = (p: Partial<PairRule>) => setRule((r) => ({ ...r, ...p }));
  const name = (id: string) => sp.find((s) => s.id === id)?.name || id;
  return (
    <Modal wide kicker="Толерантность к смешиванию" title="Правила смешения кровей" onClose={onClose}>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        <Field label="Первый вид">
          <select className="inp" value={a} onChange={(e) => load(e.target.value, b)}>
            {sp.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Второй вид">
          <select className="inp" value={b} onChange={(e) => load(a, e.target.value)}>
            {sp.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Шанс здорового потомка, %">
          <NumberInput value={rule.healthyChance} onChange={(n) => set({ healthyChance: n })} />
        </Field>
        <Field label="Шанс дебаффов при нездоровом, %">
          <NumberInput value={rule.debuffChance} onChange={(n) => set({ debuffChance: n })} />
        </Field>
        <Field label="Химеры допустимы?">
          <select className="inp" value={String(rule.chimeraAllowed)} onChange={(e) => set({ chimeraAllowed: e.target.value === "true" })}>
            <option value="true">Да</option>
            <option value="false">Нет — только чистое повторение родителя (статы подавлены)</option>
          </select>
        </Field>
        <Field label="Шанс химеры, %">
          <NumberInput value={rule.chimeraChance} onChange={(n) => set({ chimeraChance: n })} />
        </Field>
        <Section>Факты этой связи (приколы смешения)</Section>
        <FactRows
          facts={rule.facts}
          onChange={(facts) => set({ facts })}
          hint="Особенности, которые могут появиться у потомков именно этой пары видов."
        />
        <div className="sm:col-span-2">
          <button
            className="btn btn-primary"
            onClick={() => {
              if (a === b) return alert("Выберите два разных вида");
              onSave({ ...rule, key: pairKey(a, b), facts: rule.facts.filter((f) => f.text.trim()) });
            }}
          >
            Сохранить сочетание
          </button>
        </div>
        <Section>Заданные правила</Section>
        <div className="sm:col-span-2">
          {state.pairRules.map((r) => {
            const [x, y] = r.key.split("|");
            return (
              <div key={r.key} className="mb-1.5 flex items-center gap-2 border border-[#555] bg-[#333] px-3 py-1.5 text-[13px] uppercase">
                <button className="flex-1 text-left" onClick={() => load(x, y)}>
                  <b>{name(x)}</b> × <b>{name(y)}</b>
                  <span className="ml-2 text-[11px] text-[#a9a5a4]">
                    здоровых {r.healthyChance}% · химера {r.chimeraAllowed ? r.chimeraChance + "%" : "запрещена"} · дебафф {r.debuffChance}%
                  </span>
                </button>
                <button className="btn btn-sm btn-danger" onClick={() => onDelete(r.key)}>
                  ×
                </button>
              </div>
            );
          })}
          {!state.pairRules.length && (
            <div className="text-[12px] text-[#a9a5a4]">
              Правил пока нет. Для незаданных сочетаний: 70% здорового потомка, 45% шанс химеры, 30% дебаффов.
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
