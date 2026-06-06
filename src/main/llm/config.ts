import { readSettings } from '../settings/store';
import { getAnthropicKey } from '../settings/secrets';

// Interface conservée pour chat-handler (pas de churn LLM).
export interface LLMConfig {
  provider: 'ollama' | 'anthropic';
  ollamaModel: string;
  anthropicModel: string;
}

export async function loadLLMConfig(): Promise<LLMConfig> {
  const { app } = await import('electron');
  const { join } = await import('node:path');
  const s = readSettings(join(app.getPath('userData'), 'settings.json'));
  return { provider: s.provider, ollamaModel: s.ollamaModel, anthropicModel: s.anthropicModel };
}

// safeStorage primaire, ANTHROPIC_API_KEY en secours.
export function anthropicApiKey(): string | undefined {
  return getAnthropicKey() ?? process.env.ANTHROPIC_API_KEY;
}
