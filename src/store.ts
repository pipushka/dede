import type { AppState, CharDraft, Character, PairRule, Species } from "./types";
import { sanitizeState } from "./utils";

function syncPartners(chars: Character[], c: Character): Character[] {
  return chars.map((o) => {
    if (o.id === c.id) return c;
    const has = o.partners.includes(c.id);
    const should = c.partners.includes(o.id);
    if (has === should) return o;
    return { ...o, partners: should ? [...o.partners, c.id] : o.partners.filter((x) => x !== c.id) };
  });
}

export function addCharacter(s: AppState, draft: CharDraft): { state: AppState; id: string } {
  const id = `p${s.nextId}`;
  const c: Character = { ...draft, id };
  return {
    id,
    state: { ...s, nextId: s.nextId + 1, characters: syncPartners([...s.characters, c], c) },
  };
}

export function updateCharacter(s: AppState, id: string, draft: CharDraft): AppState {
  const c: Character = { ...draft, id };
  const chars = syncPartners(
    s.characters.map((o) => (o.id === id ? c : o)),
    c,
  );
  return sanitizeState({ ...s, characters: chars });
}

export function deleteCharacter(s: AppState, id: string): AppState {
  return {
    ...s,
    characters: s.characters
      .filter((c) => c.id !== id)
      .map((c) => ({
        ...c,
        parents: c.parents.filter((p) => p !== id),
        partners: c.partners.filter((p) => p !== id),
        socialRelations: (c.socialRelations || []).filter((relation) => relation.characterId !== id),
      })),
  };
}

export function updateSpecies(s: AppState, sp: Species): AppState {
  return { ...s, species: s.species.map((x) => (x.id === sp.id ? sp : x)) };
}

export function savePairRule(s: AppState, rule: PairRule): AppState {
  const has = s.pairRules.some((p) => p.key === rule.key);
  return { ...s, pairRules: has ? s.pairRules.map((p) => (p.key === rule.key ? rule : p)) : [...s.pairRules, rule] };
}

export function deletePairRule(s: AppState, key: string): AppState {
  return { ...s, pairRules: s.pairRules.filter((p) => p.key !== key) };
}
