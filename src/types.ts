export type Sentiment = "positive" | "neutral" | "negative";

export interface Fact {
  id: string;
  text: string;
  sentiment: Sentiment;
  chance: number; // шанс выпасть / передаться потомку, %
}

export type BloodGrade = "R" | "RE" | "E";
export type SpectrumDirection = "forward" | "backward";

/** Гибкий цветовой диапазон для одной градации крови. */
export interface BloodColorRange {
  start: string;
  end: string;
  direction: SpectrumDirection;
  minusPosition: number; // положение насыщенности со знаком «−», 0..100
  plusPosition: number; // положение насыщенности со знаком «+», 0..100
}

export interface Species {
  id: string;
  name: string; // во множественном числе — для списка
  single: string; // в единственном — над именем на древе
  color: string; // цвет строки в инструментарии
  bloodColor: string; // основной тон спектра крови вида
  bloodBaseColors?: { R: string; RE: string; E: string }; // legacy: базовые цвета старого формата
  bloodRanges?: Record<BloodGrade, BloodColorRange>; // независимые настраиваемые спектры R / RE / E
  races: string[];
  bloodFreq: Record<string, number>; // R+, R-, RE+, ...
  viscosityEnabled: boolean;
  viscosity: number; // 0..10
  viscosityRandom: number; // разброс, 0..10
  gradientChance: number; // %
  toxicity: number; // 0..10
  toxicityRandom: number;
  scents: string[];
  colorBlendChance: number; // шанс смешать цвета родителей, %
  raceMixChance: number; // шанс смешения рас внутри вида, %
  facts: Fact[];
}

export interface PairRule {
  key: string;
  healthyChance: number;
  chimeraChance: number;
  chimeraAllowed: boolean;
  debuffChance: number;
  facts: Fact[];
}

export interface Component {
  speciesId: string;
  race: string;
  percent: number;
}

export type SocialRelationType =
  | "adoptive-parent"
  | "adopted-child"
  | "step-parent"
  | "step-child"
  | "guardian"
  | "ward"
  | "godparent"
  | "godchild"
  | "milk-sibling"
  | "named-sibling";

export interface SocialRelation {
  characterId: string;
  type: SocialRelationType;
}

export interface CharFact {
  id: string;
  text: string;
  sentiment: Sentiment;
  source?: string;
}

export interface Character {
  id: string;
  name: string;
  surname: string;
  comp: Component[];
  blood: string;
  color: string;
  color2: string;
  gradient: boolean;
  viscosity: number;
  toxicity: number;
  scent: string;
  facts: CharFact[];
  condition: "Здоров" | "Ослаблен";
  parents: string[];
  partners: string[];
  socialRelations?: SocialRelation[];
  birthYear?: number;
  deathYear?: number;
  notes: string;
  geneticNote: string;
}

export type CharDraft = Omit<Character, "id">;

export interface AppState {
  version: 2;
  species: Species[];
  pairRules: PairRule[];
  characters: Character[];
  nextId: number;
}
