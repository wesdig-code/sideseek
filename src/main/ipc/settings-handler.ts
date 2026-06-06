import { ipcMain, app } from 'electron';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { readSettings, writeSettings } from '../settings/store';
import { setAnthropicKey, getAnthropicKey, hasAnthropicKey } from '../settings/secrets';
import { SettingsSchema, type Settings } from '../../shared/settings-schema';

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json');
}

export function registerSettingsHandlers(): void {
  // Lit les réglages (defaults si absent). Ne renvoie JAMAIS la clé.
  ipcMain.handle('settings:get', (): Settings => readSettings(settingsPath()));

  ipcMain.handle('settings:set', (_e, raw: unknown): { ok: true } | { error: string } => {
    try {
      writeSettings(settingsPath(), SettingsSchema.parse(raw));
      return { ok: true };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  });

  ipcMain.handle('settings:hasAnthropicKey', (): boolean => hasAnthropicKey());

  ipcMain.handle(
    'settings:setAnthropicKey',
    (_e, { key }: { key: string }): { ok: true } | { error: string } => {
      try {
        setAnthropicKey(key);
        return { ok: true };
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) };
      }
    },
  );

  ipcMain.handle(
    'settings:listOllamaModels',
    async (_e, { ollamaUrl }: { ollamaUrl: string }): Promise<{ models: string[] } | { error: string }> => {
      try {
        const r = await fetch(`${ollamaUrl}/api/tags`);
        if (!r.ok) return { error: `Ollama a répondu ${r.status}` };
        const data = (await r.json()) as { models?: { name: string }[] };
        return { models: (data.models ?? []).map((m) => m.name) };
      } catch {
        return { error: 'Ollama injoignable' };
      }
    },
  );

  ipcMain.handle(
    'settings:testConnection',
    async (
      _e,
      payload: { provider: 'ollama' | 'anthropic'; ollamaUrl?: string; anthropicKey?: string },
    ): Promise<{ ok: boolean; detail: string }> => {
      if (payload.provider === 'ollama') {
        if (!payload.ollamaUrl) return { ok: false, detail: 'URL Ollama manquante' };
        try {
          const r = await fetch(`${payload.ollamaUrl}/api/tags`);
          if (!r.ok) return { ok: false, detail: `Ollama a répondu ${r.status}` };
          const n = ((await r.json()) as { models?: unknown[] }).models?.length ?? 0;
          return { ok: true, detail: `${n} modèle${n > 1 ? 's' : ''} détecté${n > 1 ? 's' : ''}` };
        } catch {
          return { ok: false, detail: 'Ollama injoignable' };
        }
      }
      // Anthropic : clé du payload (saisie en cours) sinon clé enregistrée.
      const key = payload.anthropicKey || getAnthropicKey();
      if (!key) return { ok: false, detail: 'Aucune clé à tester' };
      try {
        await new Anthropic({ apiKey: key }).models.list(); // appel léger, pas de génération
        return { ok: true, detail: 'Clé valide' };
      } catch (e) {
        if ((e as { status?: number }).status === 401) return { ok: false, detail: 'Clé refusée (401)' };
        return { ok: false, detail: e instanceof Error ? e.message : String(e) };
      }
    },
  );
}
