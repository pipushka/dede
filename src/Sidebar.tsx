import { useMemo, useState } from "react";
import { BLOOD_LEVELS } from "./data";
import type { AppState, Character } from "./types";
import { fullName, isPure, plural, primarySpeciesId, speciesShares } from "./utils";

type Tab = "info" | "mixtures" | "species";

interface Props {
  state: AppState;
  selectedSpeciesId: string | null;
  onSelectSpecies: (id: string | null) => void;
  onEditSpecies: (id: string) => void;
  onOpenPairs: (id?: string, secondId?: string) => void;
  onJump: (id: string) => void;
}

const sentimentColor = { positive: "#9fd8b4", neutral: "#e6e2e1", negative: "#ff9b97" } as const;

function useStats(state: AppState) {
  return useMemo(
    () =>
      state.species.map((species) => {
        const members = state.characters.filter((character) => primarySpeciesId(character) === species.id);
        const pure = members.filter(isPure);
        const chim = members.filter((character) => !isPure(character));
        const admix = state.characters.filter(
          (character) =>
            primarySpeciesId(character) !== species.id &&
            speciesShares(character.comp).some((part) => part.speciesId === species.id),
        );
        return { species, members, pure, chim, admix };
      }),
    [state.species, state.characters],
  );
}

function Expandable({
  label,
  list,
  onJump,
}: {
  label: string;
  list: Character[];
  onJump: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-1">
      <button
        className="text-left text-[12px] uppercase leading-tight text-[#f0ecea] hover:text-white disabled:opacity-50"
        disabled={!list.length}
        onClick={() => setOpen((value) => !value)}
      >
        — {list.length} {label}{" "}
        {list.length > 0 && <span className="text-[10px] normal-case text-[#aaa5a4]">({open ? "свернуть" : "показать"})</span>}
      </button>
      {open && (
        <div className="scroll-thin ml-3 mt-1 max-h-36 overflow-y-auto border-l border-[#777] pl-2">
          {list.map((character) => (
            <button
              key={character.id}
              className="block w-full truncate py-0.5 text-left text-[11px] uppercase text-[#d3cecd] hover:text-white"
              onClick={() => onJump(character.id)}
            >
              {fullName(character)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SpeciesDetails({
  stat,
  state,
  onJump,
  onEditSpecies,
  onOpenPairs,
}: {
  stat: ReturnType<typeof useStats>[number];
  state: AppState;
  onJump: (id: string) => void;
  onEditSpecies: (id: string) => void;
  onOpenPairs: (id?: string, secondId?: string) => void;
}) {
  const { species, members, pure, chim, admix } = stat;
  const rules = state.pairRules.filter((rule) => rule.key.split("|").includes(species.id));
  const totalWeight = BLOOD_LEVELS.reduce((sum, blood) => sum + (Number(species.bloodFreq[blood]) || 0), 0) || 1;
  const bloodCount = (blood: string) => members.filter((character) => character.blood === blood).length;
  const raceRows = species.races.map((race) => ({
    race,
    count: pure.filter((character) => character.comp[0]?.race === race).length,
  }));
  const noRace = pure.filter((character) => !character.comp[0]?.race || !species.races.includes(character.comp[0].race)).length;

  return (
    <div className="mt-4 border-t border-[#666] pt-3 pb-5">
      <div className="mb-2 h-[3px] rounded-full" style={{ background: species.color }} />
      <div className="text-[21px] font-bold uppercase leading-none text-[#f2eeee]">{species.name}</div>
      <div className="mt-1 text-[11px] uppercase leading-snug text-[#c9c4c3]">
        {species.races.length ? species.races.join(" | ") : "Расы не заданы"}
      </div>

      <div className="mt-4 text-[12px] font-bold uppercase">
        {members.length} {plural(members.length, "персонаж", "персонажа", "персонажей")}
      </div>
      <div className="mt-2">
        <Expandable label="чистых" list={pure} onJump={onJump} />
        <Expandable label="химер" list={chim} onJump={onJump} />
        {admix.length > 0 && <Expandable label="с примесью в других видах" list={admix} onJump={onJump} />}
      </div>

      <div className="mt-3 space-y-0.5 text-[11px] uppercase leading-snug text-[#e4dfde]">
        {raceRows.map(({ race, count }) => (
          <div key={race}>
            {count} · {race}
          </div>
        ))}
        {!species.races.length && <div>{noRace} · без расы (чистые)</div>}
        <div>{chim.length} · химер</div>
      </div>

      <div className="mt-5 text-[14px] font-bold uppercase">Для статистики</div>
      <div className="mt-1 text-[11px] uppercase text-[#c9c4c3]">Частоты насыщенности крови</div>
      <div className="mt-1 grid grid-cols-2 gap-y-0.5 text-[12px] uppercase">
        {BLOOD_LEVELS.map((blood) => (
          <div key={blood} className="flex items-baseline justify-between gap-1 pr-3">
            <span className="font-bold text-[#f0ecea]">{blood}</span>
            <span className="text-[10px] text-[#c9c4c3]">
              {Math.round(((Number(species.bloodFreq[blood]) || 0) / totalWeight) * 100)}% · {bloodCount(blood)} чел.
            </span>
          </div>
        ))}
      </div>

      <div className="mt-5 text-[14px] font-bold uppercase">Консистенция</div>
      <div className="mt-1 space-y-0.5 text-[11px] uppercase leading-snug text-[#e2dddc]">
        <div>
          Вязкость: {species.viscosityEnabled ? `${species.viscosity}/10 (±${species.viscosityRandom})` : "нет"}
          {species.viscosityEnabled && <span className="text-[#aaa5a4]"> · градиент {species.gradientChance}%</span>}
        </div>
        <div>Токсичность: {species.toxicity}/10 (±{species.toxicityRandom})</div>
        <div>Запах: {species.scents.join(" / ") || "—"}</div>
        <div className="text-[#aaa5a4]">
          Смешение цветов: {species.colorBlendChance}% · смешение рас: {species.raceMixChance}%
        </div>
      </div>

      <div className="mt-5 text-[14px] font-bold uppercase">Факты крови</div>
      <div className="mt-1 space-y-1 text-[11px] uppercase leading-snug">
        {species.facts.length ? (
          species.facts.map((fact) => (
            <div key={fact.id} style={{ color: sentimentColor[fact.sentiment] }}>
              — {fact.text || "…"} <span className="text-[10px] text-[#aaa5a4]">{fact.chance}%</span>
            </div>
          ))
        ) : (
          <div className="text-[#aaa5a4]">Не заданы</div>
        )}
      </div>

      <div className="mt-5 text-[14px] font-bold uppercase">Смешение с другими видами</div>
      <div className="mt-1 space-y-1 text-[11px] uppercase leading-snug text-[#e2dddc]">
        {rules.length ? (
          rules.map((rule) => {
            const otherId = rule.key.split("|").find((id) => id !== species.id) || species.id;
            const other = state.species.find((item) => item.id === otherId);
            return (
              <button
                className="block w-full text-left hover:text-white"
                key={rule.key}
                onClick={() => onOpenPairs(species.id, otherId)}
              >
                × {other?.name || "Неизвестный вид"}: здоровых {rule.healthyChance}% ·{" "}
                {rule.chimeraAllowed ? `химера ${rule.chimeraChance}%` : "химер нет"}
              </button>
            );
          })
        ) : (
          <div className="text-[#aaa5a4]">Стандартные шансы</div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <button className="btn btn-sm" onClick={() => onEditSpecies(species.id)}>
          Изменить параметры вида
        </button>
      </div>
    </div>
  );
}

function InfoTab({ props, stats }: { props: Props; stats: ReturnType<typeof useStats> }) {
  const { state, selectedSpeciesId, onSelectSpecies, onJump, onEditSpecies, onOpenPairs } = props;
  const selected = stats.find((item) => item.species.id === selectedSpeciesId);
  const pureTotal = state.characters.filter(isPure).length;
  const mixedTotal = state.characters.length - pureTotal;
  const links = state.characters.reduce((sum, character) => sum + character.parents.length, 0);

  return (
    <>
      <div className="border-b border-[#666] pb-3 text-[11px] uppercase leading-relaxed text-[#d0cbca]">
        Всего: {state.characters.length} {plural(state.characters.length, "персонаж", "персонажа", "персонажей")} · {links} связей
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-[#aaa5a4]">
          <span>Чистых: {pureTotal}</span>
          <span>Смешанных: {mixedTotal}</span>
        </div>
      </div>
      <div className="mt-3 text-[13px] font-bold uppercase text-[#f0ecea]">Виды и состав древа</div>
      <div className="mt-1">
        {stats.map(({ species, members, pure, chim }) => {
          const active = selectedSpeciesId === species.id;
          const bloodCounts = BLOOD_LEVELS.map((blood) => `${blood} ${members.filter((character) => character.blood === blood).length}`).join(" · ");
          return (
            <button
              key={species.id}
              onClick={() => onSelectSpecies(active ? null : species.id)}
              className={`block w-full border-b border-[#5b5b5b] py-2 text-left transition hover:bg-[#505050] ${active ? "bg-[#505050]" : "bg-transparent"}`}
            >
              <span className="block text-[12px] font-bold uppercase leading-tight" style={{ color: species.color }}>
                — {species.name}
              </span>
              <span className="mt-0.5 block pl-3 text-[10px] uppercase leading-snug text-[#d2cecd]">
                {members.length} чел. · {pure.length} чистых · {chim.length} химер
              </span>
              <span className="block truncate pl-3 text-[9px] uppercase text-[#aaa5a4]">{bloodCounts}</span>
            </button>
          );
        })}
      </div>
      {selected ? (
        <SpeciesDetails
          stat={selected}
          state={state}
          onJump={onJump}
          onEditSpecies={onEditSpecies}
          onOpenPairs={onOpenPairs}
        />
      ) : (
        <div className="mt-4 border-t border-[#666] pt-3 text-[11px] uppercase leading-relaxed text-[#c0bbba]">
          Выберите вид в списке, чтобы посмотреть его статистику, состав крови, факты и совместимость.
        </div>
      )}
      <div className="mt-5 border-t border-[#666] pt-3">
        <div className="text-[13px] font-bold uppercase">Обозначения крови</div>
        <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[11px] font-bold">
          {BLOOD_LEVELS.map((blood) => (
            <div key={blood} className="border border-[#666] bg-[#3e3e3e] px-1 py-1.5">{blood}</div>
          ))}
        </div>
      </div>
    </>
  );
}

function MixturesTab({ props }: { props: Props }) {
  const { state, onOpenPairs } = props;
  const name = (id: string) => state.species.find((species) => species.id === id)?.name || id;
  return (
    <>
      <div className="text-[11px] uppercase leading-relaxed text-[#c8c3c2]">
        Для каждой пары видов можно задать вероятность здорового потомка, образования химеры, дебаффов и отдельные наследуемые факты.
      </div>
      <button className="btn btn-primary mt-3 w-full" onClick={() => onOpenPairs()}>
        ＋ Настроить смешение
      </button>
      <div className="mt-5 text-[13px] font-bold uppercase">Заданные сочетания · {state.pairRules.length}</div>
      <div className="mt-2 border-t border-[#666]">
        {state.pairRules.map((rule) => {
          const [a, b] = rule.key.split("|");
          return (
            <div key={rule.key} className="flex items-center gap-2 border-b border-[#5c5c5c] py-2">
              <button className="min-w-0 flex-1 text-left" onClick={() => onOpenPairs(a, b)}>
                <span className="block text-[12px] font-bold uppercase text-[#f0ecea]">{name(a)} × {name(b)}</span>
                <span className="mt-0.5 block text-[10px] uppercase leading-snug text-[#c4bfbe]">
                  Здоровых: {rule.healthyChance}% · Химера: {rule.chimeraAllowed ? `${rule.chimeraChance}%` : "запрещена"} · Дебафф: {rule.debuffChance}%
                </span>
                {rule.facts.length > 0 && <span className="mt-0.5 block text-[9px] uppercase text-[#aaa5a4]">Фактов связи: {rule.facts.length}</span>}
              </button>
              <button className="btn btn-sm" onClick={() => onOpenPairs(a, b)}>Изменить</button>
            </div>
          );
        })}
        {!state.pairRules.length && (
          <div className="py-3 text-[11px] uppercase leading-relaxed text-[#aaa5a4]">
            Отдельных правил пока нет. Для незаданных сочетаний действуют стандартные шансы: 70% здорового потомка, 45% химеры и 30% дебаффов.
          </div>
        )}
      </div>
      <div className="mt-5 border-t border-[#666] pt-3">
        <div className="text-[13px] font-bold uppercase">Что настраивается</div>
        <div className="mt-2 space-y-1 text-[10px] uppercase leading-relaxed text-[#d0cbca]">
          <div>— Вероятность здорового потомка</div>
          <div>— Вероятность выраженных дебаффов</div>
          <div>— Разрешение или запрет химер</div>
          <div>— Шанс образования смешанной крови</div>
          <div>— Индивидуальные факты этой связи</div>
        </div>
      </div>
    </>
  );
}

function SpeciesTab({ props, stats }: { props: Props; stats: ReturnType<typeof useStats> }) {
  const { onEditSpecies } = props;
  return (
    <>
      <div className="text-[11px] uppercase leading-relaxed text-[#c8c3c2]">
        Здесь хранится золотой стандарт каждого вида. Изменения применяются к новым персонажам и при расчёте наследования.
      </div>
      <div className="mt-4 text-[13px] font-bold uppercase">Справочник · {stats.length} видов</div>
      <div className="mt-2 border-t border-[#666]">
        {stats.map(({ species, members, pure, chim }) => (
          <div key={species.id} className="flex items-center gap-2 border-b border-[#5b5b5b] py-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: species.color }} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-bold uppercase leading-tight" style={{ color: species.color }}>{species.name}</div>
              <div className="mt-0.5 text-[10px] uppercase text-[#bdb8b7]">
                {members.length} всего · {pure.length} чистых · {chim.length} смешанных
              </div>
            </div>
            <button className="btn btn-sm" onClick={() => onEditSpecies(species.id)}>Изменить</button>
          </div>
        ))}
      </div>
      <div className="mt-5 border-t border-[#666] pt-3 text-[10px] uppercase leading-relaxed text-[#aaa5a4]">
        В настройках вида доступны расы, цвета, частоты R+/R−/RE+/RE−/E+/E−, вязкость, токсичность, запахи, вероятности наследования и заготовки фактов крови.
      </div>
    </>
  );
}

export default function Sidebar(props: Props) {
  const [tab, setTab] = useState<Tab>("info");
  const stats = useStats(props.state);
  const title = tab === "info" ? "Статистика и шансы" : tab === "mixtures" ? "Смешение кровей" : "Изменение видов";
  return (
    <aside className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#484848] text-[#f1eded] md:w-[310px] md:shrink-0">
      <div className="shrink-0 border-b border-[#666] px-4 pb-2 pt-4">
        <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#b4b0af]">Кровный архив · инструментарий</div>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <h1 className="text-[18px] font-bold uppercase leading-none tracking-wide text-[#eee9e8]">{title}</h1>
          <span className="shrink-0 text-[10px] uppercase text-[#c3bdbb]">{props.state.characters.length} перс.</span>
        </div>
      </div>

      <nav className="grid shrink-0 grid-cols-3 border-b border-[#666] px-2 pt-1" aria-label="Разделы инструментария">
        {([
          ["info", "Инфо"],
          ["mixtures", "Смеси"],
          ["species", "Виды"],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`border-b-2 px-1 py-2 text-[10px] font-bold uppercase tracking-[0.1em] transition ${
              tab === id ? "border-[#ff7771] text-white" : "border-transparent text-[#bbb6b5] hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-3">
        {tab === "info" && <InfoTab props={props} stats={stats} />}
        {tab === "mixtures" && <MixturesTab props={props} />}
        {tab === "species" && <SpeciesTab props={props} stats={stats} />}
      </div>
    </aside>
  );
}
