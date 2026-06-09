import { describe, it, expect } from 'vitest';
import {
  MessageSchema,
  LoadPresetInput,
  ListPresetsInput,
  GetCurrentStateInput,
  LoadPatternInput,
  LoadProgressionInput,
} from './chat-schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

describe('chat-schema', () => {
  it('accepte un message user avec un bloc texte', () => {
    const r = MessageSchema.safeParse({ role: 'user', content: [{ type: 'text', text: 'salut' }] });
    expect(r.success).toBe(true);
  });

  it('accepte un message assistant avec un tool_use', () => {
    const r = MessageSchema.safeParse({
      role: 'assistant',
      content: [{ type: 'tool_use', id: 't1', name: 'load_preset', input: { presetId: 'x' } }],
    });
    expect(r.success).toBe(true);
  });

  it('accepte un tool_result', () => {
    const r = MessageSchema.safeParse({
      role: 'user',
      content: [{ type: 'tool_result', toolUseId: 't1', content: 'ok', isError: false }],
    });
    expect(r.success).toBe(true);
  });

  it('rejette un type de bloc inconnu', () => {
    const r = MessageSchema.safeParse({ role: 'user', content: [{ type: 'image' }] });
    expect(r.success).toBe(false);
  });

  it('LoadPresetInput exige presetId', () => {
    expect(LoadPresetInput.safeParse({}).success).toBe(false);
    expect(LoadPresetInput.safeParse({ presetId: 'hard-techno-kit' }).success).toBe(true);
  });

  it('ListPresetsInput accepte vide et filtres optionnels', () => {
    expect(ListPresetsInput.safeParse({}).success).toBe(true);
    expect(ListPresetsInput.safeParse({ subGenre: 'forest', category: 'bass' }).success).toBe(true);
  });

  it('GetCurrentStateInput accepte un objet vide', () => {
    expect(GetCurrentStateInput.safeParse({}).success).toBe(true);
  });

  it('LoadPatternInput accepte le pattern initial', () => {
    expect(LoadPatternInput.safeParse(INITIAL_PATTERN).success).toBe(true);
  });

  it('LoadPatternInput rejette un synthParams incomplet (gotcha)', () => {
    const bad = structuredClone(INITIAL_PATTERN);
    delete (bad.tracks[0].synthParams as Record<string, number>).tune;
    expect(LoadPatternInput.safeParse(bad).success).toBe(false);
  });
});

describe('ListPresetsInput', () => {
  it('accepte category lead', () => {
    expect(ListPresetsInput.safeParse({ category: 'lead' }).success).toBe(true);
  });
  it('rejette une catégorie inconnue', () => {
    expect(ListPresetsInput.safeParse({ category: 'fx' }).success).toBe(false);
  });
});

describe('LoadProgressionInput', () => {
  it('accepte une progression valide', () => {
    expect(
      LoadProgressionInput.safeParse({
        notes: [['A3', 'C4', 'E4'], [], ['F3']],
        key: { root: 'A', scale: 'minor' },
      }).success,
    ).toBe(true);
  });

  it('rejette une hauteur invalide (bémol)', () => {
    expect(
      LoadProgressionInput.safeParse({
        notes: [['Ab3']],
        key: { root: 'A', scale: 'minor' },
      }).success,
    ).toBe(false);
  });

  it('accepte les tableaux intérieurs vides (pas silencieux)', () => {
    expect(
      LoadProgressionInput.safeParse({
        notes: [[], [], []],
        key: { root: 'C', scale: 'minor' },
      }).success,
    ).toBe(true);
  });
});
