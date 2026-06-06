import type { Settings } from '../../shared/settings-schema';

// Fin wrapper typé autour de window.sideseek.settings (IPC).
// Le bridge n'existe que dans le renderer Electron ; en revue navigateur il est absent.
const bridge = () => {
  const api = window.sideseek?.settings;
  if (!api) throw new Error('bridge settings indisponible (hors Electron ?)');
  return api;
};

export const getSettings = (): Promise<Settings> => bridge().get();
export const setSettings = (s: Settings) => bridge().set(s);
export const hasAnthropicKey = (): Promise<boolean> => bridge().hasAnthropicKey();
export const setAnthropicKey = (key: string) => bridge().setAnthropicKey(key);
export const testConnection = (p: {
  provider: 'ollama' | 'anthropic';
  ollamaUrl?: string;
  anthropicKey?: string;
}) => bridge().testConnection(p);
export const listOllamaModels = (ollamaUrl: string) => bridge().listOllamaModels({ ollamaUrl });
