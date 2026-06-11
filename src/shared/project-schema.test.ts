import { describe, it, expect } from 'vitest';
import { ProjectSchema, SessionSchema, ProjectMetaSchema } from './project-schema';
import { makeEmptySong } from './song-schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

describe('project-schema', () => {
  it('ProjectSchema accepte un projet avec un pattern valide', () => {
    const r = ProjectSchema.safeParse({ id: 'a-1', name: 'Test', savedAt: '2026-06-06T00:00:00.000Z', pattern: INITIAL_PATTERN });
    expect(r.success).toBe(true);
  });

  it('ProjectSchema rejette un pattern invalide', () => {
    const r = ProjectSchema.safeParse({ id: 'a-1', name: 'Test', savedAt: 'x', pattern: {} });
    expect(r.success).toBe(false);
  });

  it('ProjectMetaSchema exige id/name/savedAt', () => {
    expect(ProjectMetaSchema.safeParse({ id: 'a', name: 'b', savedAt: 'c' }).success).toBe(true);
    expect(ProjectMetaSchema.safeParse({ id: 'a' }).success).toBe(false);
  });

  it('SessionSchema accepte currentProject null', () => {
    const r = SessionSchema.safeParse({ pattern: INITIAL_PATTERN, currentProject: null });
    expect(r.success).toBe(true);
  });

  it('ProjectMetaSchema rejette un id non filename-safe', () => {
    expect(ProjectMetaSchema.safeParse({ id: '../evil', name: 'x', savedAt: 't' }).success).toBe(false);
    expect(ProjectMetaSchema.safeParse({ id: 'ok-123', name: 'x', savedAt: 't' }).success).toBe(true);
  });
});

describe('SessionSchema — song optionnel', () => {
  it('accepte une session sans song (rétro-compat) → song null', () => {
    const r = SessionSchema.safeParse({ pattern: INITIAL_PATTERN, currentProject: null });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.song).toBeNull();
  });
  it('accepte une session avec song', () => {
    const r = SessionSchema.safeParse({ pattern: INITIAL_PATTERN, currentProject: null, song: makeEmptySong() });
    expect(r.success).toBe(true);
  });
});
