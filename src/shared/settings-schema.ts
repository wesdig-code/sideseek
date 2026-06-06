import { z } from 'zod';

export const SettingsSchema = z
  .object({
    // .catch(default) → un champ absent OU invalide retombe sur son default,
    // sans faire échouer le parse des autres champs (résilience champ par champ).
    provider: z.enum(['ollama', 'anthropic']).catch('ollama'),
    ollamaUrl: z.string().url().catch('http://localhost:11434'),
    ollamaModel: z.string().min(1).catch('llama3.1:8b'),
    anthropicModel: z.string().min(1).catch('claude-opus-4-8'),
  })
  .strip(); // ignore les clés inconnues d'un settings.json édité à la main

export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = SettingsSchema.parse({});
