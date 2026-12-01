import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INITIAL_PATTERN } from '../../renderer/store/initial-pattern';

const handlers = vi.hoisted(() => ({
  invoke: new Map<string, (...args: any[]) => any>(),
  sync: new Map<string, (...args: any[]) => any>(),
  directory: '',
}));

vi.mock('electron', () => ({
  app: { getPath: () => handlers.directory },
  ipcMain: {
    handle: (name: string, handler: (...args: any[]) => any) => handlers.invoke.set(name, handler),
    on: (name: string, handler: (...args: any[]) => any) => handlers.sync.set(name, handler),
  },
}));

import { registerStorageHandlers } from './storage-handler';

beforeEach(() => {
  handlers.directory = mkdtempSync(join(tmpdir(), 'sideseek-session-'));
  handlers.invoke.clear();
  handlers.sync.clear();
  registerStorageHandlers();
});

afterEach(() => rmSync(handlers.directory, { recursive: true, force: true }));

describe('session IPC', () => {
  it('écrit la session synchronement pour la fermeture', () => {
    const event: { returnValue?: unknown } = {};
    handlers.sync.get('session:saveSync')!(event, { pattern: INITIAL_PATTERN, song: null, currentProject: null });
    expect(event.returnValue).toEqual({ ok: true });
    const saved = JSON.parse(readFileSync(join(handlers.directory, 'session.json'), 'utf-8'));
    expect(saved.pattern.bpm).toBe(INITIAL_PATTERN.bpm);
  });

  it('remonte une erreur de validation pour la sauvegarde automatique', () => {
    expect(() => handlers.invoke.get('session:save')!({}, {})).toThrow();
  });

  it('remonte une erreur de validation lors de la fermeture', () => {
    const event: { returnValue?: unknown } = {};
    handlers.sync.get('session:saveSync')!(event, {});
    expect(event.returnValue).toEqual({ error: expect.any(String) });
  });
});
