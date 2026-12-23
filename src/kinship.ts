import type { Character, SocialRelation } from "./types";
import { fullName } from "./utils";

export type RelativeGroupKey = "partners" | "parents" | "children" | "siblings" | "direct" | "collateral" | "affinity" | "social";
export interface RelativeEntry {
  character: Character;
  labels: string[];
  group: RelativeGroupKey;
  blood: boolean;
}
export interface RelativeGroup {
  key: RelativeGroupKey;
  title: string;
  entries: RelativeEntry[];
}

const GROUP_TITLES: Record<RelativeGroupKey, string> = {
  partners: "Партнёры",
  parents: "Родители",
  children: "Дети",
  siblings: "Братья и сёстры",
  direct: "Другие прямые родственники",
  collateral: "Остальные кровные родственники · боковые ветви",
  affinity: "Свойственники кровных сиблингов",
  social: "Приёмное, сводное и социальное родство",
};

const SOCIAL_LABELS: Record<SocialRelation["type"], string> = {
  "adoptive-parent": "приёмный родитель",
  "adopted-child": "приёмный ребёнок",
  "step-parent": "отчим / мачеха",
  "step-child": "пасынок / падчерица",
  guardian: "опекун",
  ward: "подопечный",
  godparent: "крёстный / крёстная",
  godchild: "крестник / крестница",
  "milk-sibling": "молочный брат / молочная сестра",
  "named-sibling": "названый брат / названая сестра",
};

const inverseSocial: Record<SocialRelation["type"], SocialRelation["type"]> = {
  "adoptive-parent": "adopted-child",
  "adopted-child": "adoptive-parent",
  "step-parent": "step-child",
  "step-child": "step-parent",
  guardian: "ward",
  ward: "guardian",
  godparent: "godchild",
  godchild: "godparent",
  "milk-sibling": "milk-sibling",
  "named-sibling": "named-sibling",
};

const byIdMap = (characters: Character[]) => new Map(characters.map((c) => [c.id, c]));
const parentsOf = (c: Character | undefined, map: Map<string, Character>) =>
  Array.from(new Set((c?.parents || []).filter((id) => id !== c?.id && map.has(id))));

/** Все известные предки с кратчайшим расстоянием в поколениях. Циклы в данных безопасно игнорируются. */
export function ancestorDistances(characters: Character[], id: string): Map<string, number> {
  const map = byIdMap(characters);
  const result = new Map<string, number>([[id, 0]]);
  const queue = [id];
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    const nextDepth = (result.get(current) || 0) + 1;
    parentsOf(map.get(current), map).forEach((parentId) => {
      const previous = result.get(parentId);
      if (previous !== undefined && previous <= nextDepth) return;
      result.set(parentId, nextDepth);
      queue.push(parentId);
    });
  }
  return result;
}

function cousinPrefix(degree: number) {
  const names: Record<number, string> = {
    1: "двоюродный",
    2: "троюродный",
    3: "четвероюродный",
    4: "пятиюродный",
    5: "шестиюродный",
    6: "семиюродный",
  };
  return names[degree] || `${degree + 1}-юродный`;
}

function generationWord(n: number) {
  return `${n} ${n === 1 ? "поколение" : n >= 2 && n <= 4 ? "поколения" : "поколений"}`;
}

export interface BloodRelationship {
  label: string;
  commonAncestorIds: string[];
  distanceFromSubject: number;
  distanceFromRelative: number;
}

/** Отношение target к subject по всем известным родительским ветвям. */
function bloodRelationshipFromMaps(
  map: Map<string, Character>,
  subjectId: string,
  targetId: string,
  fromSubject: Map<string, number>,
  fromTarget: Map<string, number>,
): BloodRelationship | null {
  if (subjectId === targetId || !map.has(subjectId) || !map.has(targetId)) return null;
  const commonAncestorIds = Array.from(fromSubject.keys()).filter((id) => fromTarget.has(id));
  if (!commonAncestorIds.length) return null;

  const targetIsAncestor = fromSubject.get(targetId);
  if (targetIsAncestor !== undefined) {
    const label = targetIsAncestor === 1 ? "родитель" : targetIsAncestor === 2 ? "дедушка / бабушка" : targetIsAncestor === 3 ? "прадед / прабабушка" : `предок (${generationWord(targetIsAncestor)})`;
    return { label, commonAncestorIds: [targetId], distanceFromSubject: targetIsAncestor, distanceFromRelative: 0 };
  }
  const targetIsDescendant = fromTarget.get(subjectId);
  if (targetIsDescendant !== undefined) {
    const label = targetIsDescendant === 1 ? "ребёнок" : targetIsDescendant === 2 ? "внук / внучка" : targetIsDescendant === 3 ? "правнук / правнучка" : `потомок (${generationWord(targetIsDescendant)})`;
    return { label, commonAncestorIds: [subjectId], distanceFromSubject: 0, distanceFromRelative: targetIsDescendant };
  }

  const candidates = commonAncestorIds
    .map((id) => ({ id, a: fromSubject.get(id)!, b: fromTarget.get(id)! }))
    .sort((x, y) => Math.max(x.a, x.b) - Math.max(y.a, y.b) || x.a + x.b - y.a - y.b || Math.abs(x.a - x.b) - Math.abs(y.a - y.b));
  const best = candidates[0];
  let label = "кровный родственник";
  if (best.a === 1 && best.b === 1) {
    const subjectParents = parentsOf(map.get(subjectId), map);
    const targetParents = new Set(parentsOf(map.get(targetId), map));
    const sharedCount = subjectParents.filter((id) => targetParents.has(id)).length;
    label = sharedCount >= 2
      ? "полнородный брат / сестра"
      : sharedCount === 1 && subjectParents.length === 2 && targetParents.size === 2
        ? "неполнородный брат / сестра"
        : sharedCount === 1
          ? "брат / сестра по общему известному родителю"
          : "боковой кровный родственник";
  } else if (best.b === 1 && best.a >= 2) {
    // Родственник находится в старшей боковой ветви выбранного персонажа.
    if (best.a === 2) label = "дядя / тётя";
    else {
      const prefix = cousinPrefix(best.a - 2);
      const feminine = prefix.replace(/ый$/, "ая");
      if (best.a === 3) label = `${prefix} дедушка / ${feminine} бабушка`;
      else if (best.a === 4) label = `${prefix} прадед / ${feminine} прабабушка`;
      else label = `${prefix} предок боковой линии (${generationWord(best.a - 1)} выше)`;
    }
  } else if (best.a === 1 && best.b >= 2) {
    // Родственник находится в младшей боковой ветви выбранного персонажа.
    if (best.b === 2) label = "племянник / племянница";
    else {
      const prefix = cousinPrefix(best.b - 2);
      const feminine = prefix.replace(/ый$/, "ая");
      if (best.b === 3) label = `${prefix} племянник / ${feminine} племянница`;
      else if (best.b === 4) label = `${prefix} внучатый племянник / ${feminine} внучатая племянница`;
      else label = `${prefix} потомок боковой линии (${generationWord(best.b - 1)} ниже)`;
    }
  } else {
    const degree = Math.max(1, Math.min(best.a, best.b) - 1);
    const prefix = cousinPrefix(degree);
    const generationGap = Math.abs(best.a - best.b);
    const femininePrefix = prefix.replace(/ый$/, "ая");
    if (generationGap === 0) {
      label = `${prefix} брат / ${femininePrefix} сестра`;
    } else if (generationGap === 1) {
      label = best.a > best.b
        ? `${prefix} дядя / ${prefix.replace(/ый$/, "ая")} тётя`
        : `${prefix} племянник / ${prefix.replace(/ый$/, "ая")} племянница`;
    } else if (generationGap === 2) {
      label = best.a > best.b
        ? `${prefix} дедушка / ${prefix.replace(/ый$/, "ая")} бабушка`
        : `${prefix} внучатый племянник / ${prefix.replace(/ый$/, "ая")} внучатая племянница`;
    } else {
      label = best.a > best.b
        ? `${prefix} боковой родственник старшего поколения (${generationGap} поколения выше)`
        : `${prefix} боковой родственник младшего поколения (${generationGap} поколения ниже)`;
    }
  }
  return { label, commonAncestorIds, distanceFromSubject: best.a, distanceFromRelative: best.b };
}

export function getBloodRelationship(characters: Character[], subjectId: string, targetId: string): BloodRelationship | null {
  const map = byIdMap(characters);
  return bloodRelationshipFromMaps(
    map,
    subjectId,
    targetId,
    ancestorDistances(characters, subjectId),
    ancestorDistances(characters, targetId),
  );
}

function partnersOf(characters: Character[], id: string) {
  const subject = characters.find((c) => c.id === id);
  const partnerIds = new Set<string>(subject?.partners || []);
  characters.forEach((character) => {
    if (character.id !== id && (character.partners || []).includes(id)) partnerIds.add(character.id);
    // Два записанных родителя общего ребёнка тоже считаются партнёрами в древе,
    // даже если отдельную связь в поле «Партнёры» ранее не добавляли.
    if ((character.parents || []).includes(id)) {
      (character.parents || []).filter((parentId) => parentId !== id).forEach((parentId) => partnerIds.add(parentId));
    }
  });
  const byId = byIdMap(characters);
  return Array.from(partnerIds).filter((partnerId) => partnerId !== id && byId.has(partnerId)).map((partnerId) => byId.get(partnerId)!);
}

function addEntry(map: Map<string, RelativeEntry>, character: Character, group: RelativeGroupKey, label: string, blood: boolean) {
  const existing = map.get(character.id);
  if (existing) {
    if (!existing.labels.includes(label)) existing.labels.push(label);
    // Кровное отношение сохраняет более точную категорию, если найдена ещё и связь через брак.
    if (blood) existing.blood = true;
    return;
  }
  map.set(character.id, { character, labels: [label], group, blood });
}

function socialLabelFor(type: SocialRelation["type"]) {
  return SOCIAL_LABELS[type] || "социальная связь";
}

/** Полный список известных отношений с приоритетными группами кровных и социальных связей. */
export function getRelativeGroups(characters: Character[], subjectId: string): RelativeGroup[] {
  const subject = characters.find((c) => c.id === subjectId);
  if (!subject) return [];
  const map = byIdMap(characters);
  const ancestry = new Map<string, Map<string, number>>();
  const ancestors = (id: string) => {
    let found = ancestry.get(id);
    if (!found) {
      found = ancestorDistances(characters, id);
      ancestry.set(id, found);
    }
    return found;
  };
  const relation = (a: string, b: string) => bloodRelationshipFromMaps(map, a, b, ancestors(a), ancestors(b));
  const entries = new Map<string, RelativeEntry>();
  const subjectPartners = partnersOf(characters, subjectId);
  const bloodRelatives = characters
    .filter((c) => c.id !== subjectId)
    .map((c) => ({ character: c, relation: relation(subjectId, c.id) }))
    .filter((x): x is { character: Character; relation: BloodRelationship } => Boolean(x.relation));

  // Приоритет первых четырёх категорий фиксирован: партнёры, родители,
  // дети, кровные сиблинги. Остальные кровные связи идут отдельными группами.
  subjectPartners.forEach((partner) => addEntry(entries, partner, "partners", "партнёр", false));

  bloodRelatives.forEach(({ character, relation }) => {
    const { distanceFromSubject: a, distanceFromRelative: b } = relation;
    let group: RelativeGroupKey;
    if (a === 1 && b === 0) group = "parents";
    else if (a === 0 && b === 1) group = "children";
    else if (a === 1 && b === 1) group = "siblings";
    else if (a === 0 || b === 0) group = "direct";
    else group = "collateral";
    addEntry(entries, character, group, relation.label, true);
  });

  // Сводные сиблинги остаются некровными и поэтому не попадают в раздел
  // кровных братьев/сестёр и не запускают подсветку свойственников.
  const subjectParents = parentsOf(subject, map);
  characters.forEach((other) => {
    if (other.id === subjectId || entries.has(other.id)) return;
    const otherParents = parentsOf(other, map);
    const stepLinked = subjectParents.some((parentId) =>
      partnersOf(characters, parentId).some((partner) => otherParents.includes(partner.id)),
    );
    if (stepLinked) addEntry(entries, other, "social", "сводный брат / сводная сестра", false);
  });

  // Свойственниками считаются только партнёры кровных сиблингов выбранного
  // персонажа. Родственники партнёров и партнёры дальних родственников
  // не подсвечиваются как часть его семейной сети.
  bloodRelatives
    .filter(({ relation }) => relation.distanceFromSubject === 1 && relation.distanceFromRelative === 1)
    .forEach(({ character: sibling }) => {
      partnersOf(characters, sibling.id).forEach((partner) => {
        if (partner.id === subjectId || subjectPartners.some((p) => p.id === partner.id)) return;
        addEntry(entries, partner, "affinity", `партнёр кровного сиблинга (${fullName(sibling)})`, false);
      });
    });

  // Явно отмеченные социальные / юридические отношения и обратные связи.
  (subject.socialRelations || []).forEach((link) => {
    const target = map.get(link.characterId);
    if (target) addEntry(entries, target, "social", socialLabelFor(link.type), false);
  });
  characters.forEach((other) => {
    (other.socialRelations || []).filter((link) => link.characterId === subjectId).forEach((link) => {
      addEntry(entries, other, "social", socialLabelFor(inverseSocial[link.type]), false);
    });
  });

  const order: RelativeGroupKey[] = ["partners", "parents", "children", "siblings", "direct", "collateral", "affinity", "social"];
  return order
    .map((key) => ({
      key,
      title: GROUP_TITLES[key],
      entries: Array.from(entries.values())
        .filter((entry) => entry.group === key)
        .sort((a, b) => fullName(a.character).localeCompare(fullName(b.character), "ru")),
    }))
    .filter((group) => group.entries.length > 0);
}

/** Множество узлов для подсветки: кровные родственники, партнёры и только свойственники кровных сиблингов. */
export function kinshipNetworkIds(characters: Character[], subjectId: string): Set<string> {
  const ids = new Set<string>([subjectId]);
  getRelativeGroups(characters, subjectId).forEach((group) => group.entries.forEach((entry) => ids.add(entry.character.id)));
  return ids;
}

/** Коэффициент родства (kinship coefficient, φ) по рекурсивному расчёту родословной. */
export function kinshipCoefficient(characters: Character[], firstId: string, secondId: string): number {
  const map = byIdMap(characters);
  const memo = new Map<string, number>();
  const active = new Set<string>();
  const keyOf = (a: string, b: string) => [a, b].sort().join("\u0000");

  const phi = (a: string, b: string): number => {
    if (!map.has(a) || !map.has(b)) return 0;
    if (a === b) {
      const parents = parentsOf(map.get(a), map);
      const f = parents.length >= 2 ? phi(parents[0], parents[1]) : 0;
      return (1 + f) / 2;
    }
    const key = keyOf(a, b);
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    if (active.has(key)) return 0; // Защита от ошибочных циклов в родословной.
    active.add(key);

    const aParents = parentsOf(map.get(a), map);
    const bParents = parentsOf(map.get(b), map);
    let value = 0;
    if (aParents.length) {
      value = (phi(aParents[0], b) + (aParents[1] ? phi(aParents[1], b) : 0)) / 2;
    } else if (bParents.length) {
      value = (phi(a, bParents[0]) + (bParents[1] ? phi(a, bParents[1]) : 0)) / 2;
    }
    active.delete(key);
    memo.set(key, value);
    return value;
  };

  return Math.max(0, Math.min(0.5, phi(firstId, secondId)));
}

export interface InbreedingReport {
  available: boolean;
  relationshipPercent: number;
  inbreedingPercent: number;
  newBloodPercent: number;
  severity: "none" | "low" | "moderate" | "high" | "critical";
  severityLabel: string;
  commonAncestors: Character[];
}

/** F потомка равен коэффициенту родства φ между его родителями. */
export function getInbreedingReport(characters: Character[], child: Character): InbreedingReport {
  const map = byIdMap(characters);
  const parentIds = parentsOf(child, map);
  if (parentIds.length < 2) {
    return {
      available: false,
      relationshipPercent: 0,
      inbreedingPercent: 0,
      newBloodPercent: 100,
      severity: "none",
      severityLabel: "Недостаточно данных",
      commonAncestors: [],
    };
  }
  const [a, b] = parentIds;
  const coefficient = kinshipCoefficient(characters, a, b);
  const relationshipPercent = Math.min(100, coefficient * 200);
  const inbreedingPercent = Math.min(100, coefficient * 100);
  const shared = ancestorDistances(characters, a);
  const other = ancestorDistances(characters, b);
  const commonAncestors = Array.from(shared.keys())
    .filter((id) => other.has(id) && map.has(id))
    .map((id) => map.get(id)!)
    .sort((x, y) => fullName(x).localeCompare(fullName(y), "ru"));

  let severity: InbreedingReport["severity"] = "none";
  let severityLabel = "Родственное смешение не выявлено";
  if (inbreedingPercent > 0 && inbreedingPercent < 1) {
    severity = "low";
    severityLabel = "Незначительное";
  } else if (inbreedingPercent >= 1 && inbreedingPercent < 6.25) {
    severity = "low";
    severityLabel = "Низкое";
  } else if (inbreedingPercent >= 6.25 && inbreedingPercent < 12.5) {
    severity = "moderate";
    severityLabel = "Умеренное";
  } else if (inbreedingPercent >= 12.5 && inbreedingPercent < 25) {
    severity = "high";
    severityLabel = "Высокое";
  } else if (inbreedingPercent >= 25) {
    severity = "critical";
    severityLabel = "Критическое";
  }

  return {
    available: true,
    relationshipPercent,
    inbreedingPercent,
    newBloodPercent: Math.max(0, 100 - relationshipPercent),
    severity,
    severityLabel,
    commonAncestors,
  };
}
