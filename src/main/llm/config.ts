import { readFileSync } from 'node:fs';

export interface LLMConfig {
  provider: 'ollama' | 'anthropic';
  ollamaModel: string;
  anthropicModel: string;
}

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  provider: 'ollama',
  ollamaModel: 'llama3.1:8b',
  anthropicModel: 'claude-opus-4-8',
};

export function readLLMConfig(path: string): LLMConfig {
  try {
    const raw = JSON.parse(readFileSync(path, 'utf-8')) as Partial<LLMConfig>;
    return { ...DEFAULT_LLM_CONFIG, ...raw };
  } catch {
    return DEFAULT_LLM_CONFIG;
  }
}

export async function loadLLMConfig(): Promise<LLMConfig> {
  const { app } = await import('electron');
  const { join } = await import('node:path');
  return readLLMConfig(join(app.getPath('userData'), 'settings.json'));
}

export function anthropicApiKey(): string | undefined {
  return process.env.ANTHROPIC_API_KEY;
}
