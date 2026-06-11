import { z } from 'zod';
import { PatternSchema } from './schema';
import { SongSchema } from './song-schema';

// Métadonnées légères (liste de projets, sans le pattern complet).
export const ProjectMetaSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'id de projet invalide'),
  name: z.string(),
  savedAt: z.string(), // ISO, posé par le main au write
});
export type ProjectMeta = z.infer<typeof ProjectMetaSchema>;

// Projet complet sur disque (song nullable pour forward-compat).
export const ProjectSchema = ProjectMetaSchema.extend({
  pattern: PatternSchema,
  song: SongSchema.nullable().default(null),
});
export type Project = z.infer<typeof ProjectSchema>;

// Buffer de travail : pattern courant + rattachement éventuel à un projet nommé.
export const SessionSchema = z.object({
  pattern: PatternSchema,
  currentProject: z.object({ id: z.string(), name: z.string() }).nullable(),
  song: SongSchema.nullable().default(null),
});
export type Session = z.infer<typeof SessionSchema>;
