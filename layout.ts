import type { Character, Species } from "./types";
import { pairKey, primarySpeciesId } from "./utils";

export const NODE_W = 148;
export const LABEL_H = 15;
export const PLATE_H = 34;
export const NODE_H = LABEL_H + PLATE_H;

/** Первый год отсчёта поколений. 2950–2979 = поколение 0, 2980–3009 = 1 и т.д. */
export const GENERATION_BASE_YEAR = 2950;
/** Продолжительность одного поколения в годах. */
export const GENERATION_SPAN = 30;

const ROW_GAP = 42;
const BLOCK_GAP = 24;
export const PARTNER_GAP = 20;
const PARTNER_STACK_GAP = 8;
const PAD = 48;

export interface Layout {
  pos: Record<string, { x: number; y: number }>;
  width: number;
  height: number;
  partnerPairs: [string, string][];
  partnerGroups: { hub: string; partners: string[] }[];
}

interface Block {
  members: string[];
  generation: number;
  left: number;
  width: number;
  height: number;
  offsets: Record<string, { x: number; y: number }>;
  componentRank: number;
  firstOrder: number;
}

class DSU {
  private parent = new Map<string, string>();

  find(id: string): string {
    if (!this.parent.has(id)) this.parent.set(id, id);
    let root = id;
    while (this.parent.get(root) !== root) root = this.parent.get(root)!;
    let current = id;
    while (this.parent.get(current) !== root) {
      const next = this.parent.get(current)!;
      this.parent.set(current, root);
      current = next;
    }
    return root;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

/**
 * Строит древо по поколениям и отдельным партнёрским группам.
 * Важно: партнёрские отношения больше НЕ склеивают всю семью в один большой
 * блок. Каждый персонаж рисуется ровно один раз, а расположение группы зависит
 * от количества партнёров у её наиболее связанного персонажа.
 */
export function computeLayout(chars: Character[], species: Species[]): Layout {
  if (!chars.length) return { pos: {}, width: 360, height: 240, partnerPairs: [], partnerGroups: [] };

  const byId = new Map(chars.map((character) => [character.id, character]));
  const order = new Map(chars.map((character, index) => [character.id, index]));
  const validParents = (character: Character) =>
    (character.parents || []).filter((id) => id !== character.id && byId.has(id)).slice(0, 2);

  // Собираем реальные партнёрские связи и пары родителей каждого ребёнка.
  const pairMap = new Map<string, [string, string]>();
  const addPair = (a: string, b: string) => {
    if (a === b || !byId.has(a) || !byId.has(b)) return;
    const key = pairKey(a, b);
    if (!pairMap.has(key)) pairMap.set(key, [a, b]);
  };
  chars.forEach((character) => {
    (character.partners || []).forEach((partnerId) => addPair(character.id, partnerId));
    const parents = validParents(character);
    if (parents.length === 2) addPair(parents[0], parents[1]);
  });
  const partnerPairs = Array.from(pairMap.values());

  const partnerAdjacency = new Map<string, string[]>();
  const connectPartner = (a: string, b: string) => {
    partnerAdjacency.set(a, [...(partnerAdjacency.get(a) || []), b]);
    partnerAdjacency.set(b, [...(partnerAdjacency.get(b) || []), a]);
  };
  partnerPairs.forEach(([a, b]) => connectPartner(a, b));
  partnerAdjacency.forEach((list, id) => partnerAdjacency.set(id, Array.from(new Set(list))));

  // Компоненты нужны только для компактной сортировки независимых семей.
  // Они больше не используются для объединения всех партнёров в один узел.
  const componentDsu = new DSU();
  chars.forEach((character) => {
    componentDsu.find(character.id);
    validParents(character).forEach((parentId) => componentDsu.union(character.id, parentId));
  });
  partnerPairs.forEach(([a, b]) => componentDsu.union(a, b));
  const components = new Map<string, string[]>();
  chars.forEach((character) => {
    const root = componentDsu.find(character.id);
    components.set(root, [...(components.get(root) || []), character.id]);
  });

  const speciesIndex = (id: string) => {
    const index = species.findIndex((item) => item.id === id);
    return index < 0 ? species.length : index;
  };
  const componentInfo = Array.from(components.entries()).map(([root, ids]) => {
    const tally = new Map<number, number>();
    ids.forEach((id) => {
      const index = speciesIndex(primarySpeciesId(byId.get(id)!));
      tally.set(index, (tally.get(index) || 0) + 1);
    });
    const dominantSpecies = Array.from(tally.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
    const firstOrder = Math.min(...ids.map((id) => order.get(id)!));
    return { root, ids, dominantSpecies, firstOrder };
  }).sort((a, b) => a.dominantSpecies - b.dominantSpecies || a.firstOrder - b.firstOrder);
  const componentRankByRoot = new Map(componentInfo.map((item, index) => [item.root, index]));
  const componentRank = (id: string) => componentRankByRoot.get(componentDsu.find(id)) ?? 0;

  // Базовый ряд зависит от года рождения: 2950, 2980, 3010 и далее.
  // Если год не указан, поколение выводится из родителей.
  const generation = new Map<string, number>();
  chars.forEach((character) => {
    const year = character.birthYear;
    const yearGeneration = typeof year === "number" && Number.isFinite(year)
      ? Math.floor((year - GENERATION_BASE_YEAR) / GENERATION_SPAN)
      : 0;
    generation.set(character.id, yearGeneration);
  });

  // Партнёры остаются в одном поколенческом ряду, а ребёнок всегда ниже
  // самого позднего из своих родителей. Несколько проходов поддерживают цепочки.
  for (let pass = 0; pass < chars.length * 2 + 4; pass++) {
    let changed = false;

    chars.forEach((character) => {
      const parents = validParents(character);
      if (!parents.length) return;
      const required = Math.max(...parents.map((id) => generation.get(id)!)) + 1;
      if (required > generation.get(character.id)!) {
        generation.set(character.id, required);
        changed = true;
      }
    });

    partnerPairs.forEach(([a, b]) => {
      const sharedGeneration = Math.max(generation.get(a)!, generation.get(b)!);
      if (generation.get(a) !== sharedGeneration) {
        generation.set(a, sharedGeneration);
        changed = true;
      }
      if (generation.get(b) !== sharedGeneration) {
        generation.set(b, sharedGeneration);
        changed = true;
      }
    });

    if (!changed) break;
  }

  // Формируем блоки размещения. Один персонаж может входить только в один блок,
  // чтобы при нескольких партнёрах не дублировать карточки на поле.
  const blocks: Block[] = [];
  const assigned = new Set<string>();
  const makeBlock = (members: string[], offsets: Record<string, { x: number; y: number }>, width: number, height: number) => {
    const validMembers = members.filter((id) => !assigned.has(id));
    if (!validMembers.length) return;
    validMembers.forEach((id) => assigned.add(id));
    const actualOffsets: Record<string, { x: number; y: number }> = {};
    validMembers.forEach((id) => (actualOffsets[id] = offsets[id] || { x: 0, y: 0 }));
    const maxRight = Math.max(...validMembers.map((id) => actualOffsets[id].x + NODE_W));
    const maxBottom = Math.max(...validMembers.map((id) => actualOffsets[id].y + NODE_H));
    blocks.push({
      members: validMembers,
      generation: Math.max(...validMembers.map((id) => generation.get(id)!)),
      left: 0,
      width: Math.max(width, maxRight),
      height: Math.max(height, maxBottom),
      offsets: actualOffsets,
      componentRank: Math.min(...validMembers.map(componentRank)),
      firstOrder: Math.min(...validMembers.map((id) => order.get(id)!)),
    });
  };

  // Сначала обрабатываем персонажей с несколькими партнёрами — они задают форму группы.
  const partnerGroups: { hub: string; partners: string[] }[] = [];
  const hubs = chars
    .map((character) => ({ id: character.id, partners: (partnerAdjacency.get(character.id) || []).filter((id) => id !== character.id) }))
    .filter((item) => item.partners.length >= 2)
    .sort((a, b) => b.partners.length - a.partners.length || order.get(a.id)! - order.get(b.id)!);

  hubs.forEach(({ id: hub, partners }) => {
    if (assigned.has(hub)) return;
    const available = partners.filter((id) => !assigned.has(id));
    if (available.length < 2) return;
    available.sort((a, b) => order.get(a)! - order.get(b)!);

    const offsets: Record<string, { x: number; y: number }> = {};
    partnerGroups.push({ hub, partners: [...available] });

    const columnStep = NODE_W + PARTNER_GAP;
    if (available.length === 1) {
      // Одна связь: основной персонаж и единственный партнёр в одной строке.
      offsets[hub] = { x: 0, y: 0 };
      offsets[available[0]] = { x: columnStep, y: 0 };
      makeBlock([hub, available[0]], offsets, NODE_W * 2 + PARTNER_GAP, NODE_H);
    } else if (available.length === 2) {
      // Две связи: партнёр слева, основной персонаж в центре, партнёр справа.
      offsets[available[0]] = { x: 0, y: 0 };
      offsets[hub] = { x: columnStep, y: 0 };
      offsets[available[1]] = { x: columnStep * 2, y: 0 };
      makeBlock([available[0], hub, available[1]], offsets, NODE_W * 3 + PARTNER_GAP * 2, NODE_H);
    } else {
      // Три и более связей: сетка из трёх колонок.
      // Первая строка: партнёр 1 | основной | партнёр 2.
      // Следующие строки: партнёр 3 | пусто | партнёр 4, затем 5 | пусто | 6 и т.д.
      // Пустая центральная колонка сохраняет вертикальную ось основного персонажа.
      const stackStep = NODE_H + PARTNER_STACK_GAP;
      const additionalPartners = available.length - 2;
      const additionalRows = Math.ceil(additionalPartners / 2);

      offsets[available[0]] = { x: 0, y: 0 };
      offsets[hub] = { x: columnStep, y: 0 };
      offsets[available[1]] = { x: columnStep * 2, y: 0 };

      available.slice(2).forEach((partnerId, index) => {
        const row = Math.floor(index / 2) + 1;
        const column = index % 2 === 0 ? 0 : 2;
        offsets[partnerId] = { x: columnStep * column, y: row * stackStep };
      });

      const height = NODE_H + additionalRows * stackStep;
      makeBlock([available[0], hub, available[1], ...available.slice(2)], offsets, NODE_W * 3 + PARTNER_GAP * 2, height);
    }
  });

  // Оставшиеся отдельные пары (в том числе родители ребёнка, не отмеченные партнёрами).
  partnerPairs.forEach(([a, b]) => {
    if (assigned.has(a) || assigned.has(b)) return;
    makeBlock(
      [a, b],
      { [a]: { x: 0, y: 0 }, [b]: { x: NODE_W + PARTNER_GAP, y: 0 } },
      NODE_W * 2 + PARTNER_GAP,
      NODE_H,
    );
  });

  // Все, кто не вошёл в партнёрскую пару или звезду, остаются одиночными узлами.
  chars.forEach((character) => {
    if (!assigned.has(character.id)) {
      makeBlock([character.id], { [character.id]: { x: 0, y: 0 } }, NODE_W, NODE_H);
    }
  });

  // Абсолютные ряды по годам. Пропущенные 30-летние интервалы сохраняют своё место.
  const minGeneration = Math.min(...blocks.map((block) => block.generation));
  const maxGeneration = Math.max(...blocks.map((block) => block.generation));
  const rowCount = maxGeneration - minGeneration + 1;
  const rows: Block[][] = Array.from({ length: rowCount }, () => []);
  blocks.forEach((block) => rows[block.generation - minGeneration].push(block));

  const childrenByParent = new Map<string, string[]>();
  chars.forEach((character) => {
    validParents(character).forEach((parentId) => {
      childrenByParent.set(parentId, [...(childrenByParent.get(parentId) || []), character.id]);
    });
  });

  const blockOf = new Map<string, Block>();
  blocks.forEach((block) => block.members.forEach((id) => blockOf.set(id, block)));
  const personCenterX = (id: string) => {
    const block = blockOf.get(id)!;
    return block.left + block.offsets[id].x + NODE_W / 2;
  };

  const rowHeights = rows.map((row) => Math.max(NODE_H, ...row.map((block) => block.height)));
  const rowTops: number[] = [];
  let rowCursor = 0;
  rowHeights.forEach((height, index) => {
    rowTops[index] = rowCursor;
    rowCursor += height + ROW_GAP;
  });

  // Начальная раскладка: независимые семьи группируются по доминирующему виду.
  rows.forEach((row) => {
    row.sort((a, b) => a.componentRank - b.componentRank || a.firstOrder - b.firstOrder);
    let cursor = 0;
    row.forEach((block) => {
      block.left = cursor;
      cursor += block.width + BLOCK_GAP;
    });
  });

  const placeRow = (row: Block[], desired: Map<Block, number>) => {
    // Дети одной и той же пары родителей сначала собираются в единый кластер.
    // Так несколько братьев/сестёр остаются центрированы под своей парой,
    // а не выстраиваются длинной цепочкой вправо от родительского центра.
    type RowUnit = { blocks: Block[]; width: number; target: number; rank: number; first: number };
    const siblingGroups = new Map<string, Block[]>();
    const looseBlocks: Block[] = [];

    row.forEach((block) => {
      if (block.members.length === 1) {
        const parents = validParents(byId.get(block.members[0])!).sort();
        if (parents.length) {
          const key = parents.join("|");
          siblingGroups.set(key, [...(siblingGroups.get(key) || []), block]);
          return;
        }
      }
      looseBlocks.push(block);
    });

    const units: RowUnit[] = [];
    siblingGroups.forEach((group) => {
      group.sort((a, b) => a.firstOrder - b.firstOrder);
      const width = group.reduce((sum, block) => sum + block.width, 0) + BLOCK_GAP * Math.max(0, group.length - 1);
      units.push({
        blocks: group,
        width,
        target: group.reduce((sum, block) => sum + (desired.get(block) ?? block.left + block.width / 2), 0) / group.length,
        rank: Math.min(...group.map((block) => block.componentRank)),
        first: Math.min(...group.map((block) => block.firstOrder)),
      });
    });
    looseBlocks.forEach((block) => units.push({
      blocks: [block],
      width: block.width,
      target: desired.get(block) ?? block.left + block.width / 2,
      rank: block.componentRank,
      first: block.firstOrder,
    }));

    units.sort((a, b) => a.target - b.target || a.rank - b.rank || a.first - b.first);
    let cursor = 0;
    units.forEach((unit) => {
      // Центрируем целую группу под родителями; если места не хватает,
      // сдвигаем группу целиком, сохраняя порядок и расстояния между детьми.
      const unitLeft = Math.max(cursor, unit.target - unit.width / 2);
      let blockLeft = unitLeft;
      unit.blocks.forEach((block) => {
        block.left = blockLeft;
        blockLeft += block.width + BLOCK_GAP;
      });
      cursor = unitLeft + unit.width + BLOCK_GAP;
    });
  };

  const desiredFromParents = (block: Block) => {
    const parentIds = Array.from(new Set(block.members.flatMap((id) => validParents(byId.get(id)!))));
    return parentIds.length
      ? parentIds.reduce((sum, id) => sum + personCenterX(id), 0) / parentIds.length
      : block.left + block.width / 2;
  };
  const desiredFromChildren = (block: Block) => {
    const childIds = Array.from(new Set(block.members.flatMap((id) => childrenByParent.get(id) || [])));
    return childIds.length
      ? childIds.reduce((sum, id) => sum + personCenterX(id), 0) / childIds.length
      : block.left + block.width / 2;
  };

  // Несколько проходов уменьшают пересечения: сначала вниз к родителям, затем вверх к детям.
  for (let pass = 0; pass < 5; pass++) {
    for (let rowIndex = 1; rowIndex < rows.length; rowIndex++) {
      const desired = new Map<Block, number>();
      rows[rowIndex].forEach((block) => desired.set(block, desiredFromParents(block)));
      placeRow(rows[rowIndex], desired);
    }
    for (let rowIndex = rows.length - 2; rowIndex >= 0; rowIndex--) {
      const desired = new Map<Block, number>();
      rows[rowIndex].forEach((block) => desired.set(block, desiredFromChildren(block)));
      placeRow(rows[rowIndex], desired);
    }
  }
  // Финальный проход закрепляет потомков под центром их родительской пары.
  for (let rowIndex = 1; rowIndex < rows.length; rowIndex++) {
    const desired = new Map<Block, number>();
    rows[rowIndex].forEach((block) => desired.set(block, desiredFromParents(block)));
    placeRow(rows[rowIndex], desired);
  }

  // Переводим координаты из поколенческих рядов в координаты бесконечного поля.
  const minLeft = Math.min(...blocks.map((block) => block.left));
  const positions: Record<string, { x: number; y: number }> = {};
  let maxRight = 0;
  blocks.forEach((block) => {
    const rowIndex = block.generation - minGeneration;
    block.members.forEach((id) => {
      const offset = block.offsets[id];
      positions[id] = {
        x: PAD + block.left - minLeft + offset.x,
        y: PAD + rowTops[rowIndex] + offset.y,
      };
    });
    maxRight = Math.max(maxRight, PAD + block.left - minLeft + block.width);
  });

  const totalHeight = PAD * 2 + rowHeights.reduce((sum, height) => sum + height, 0) + Math.max(0, rows.length - 1) * ROW_GAP;
  return {
    pos: positions,
    width: Math.max(360, maxRight + PAD),
    height: Math.max(240, totalHeight),
    partnerPairs,
    partnerGroups,
  };
}
