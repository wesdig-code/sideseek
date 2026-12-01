import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { PresetScanResult } from '../shared/preset-schema';
import type { ChatChunk, Message, ChatStartSurface } from '../shared/chat-schema';
import type { Settings } from '../shared/settings-schema';
import type { Project, ProjectMeta, Session } from '../shared/project-schema';
import type { Pattern } from '../shared/schema';
import type { Song } from '../shared/song-schema';

const api = {
  versions: {
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  },
  presets: {
    list: (): Promise<PresetScanResult> => ipcRenderer.invoke('presets:list'),
    openUserDir: (): Promise<void> => ipcRenderer.invoke('presets:openUserDir'),
  },
  chat: {
    start: (payload: { requestId: string; messages: Message[]; snapshot: string; surface: ChatStartSurface }): void =>
      ipcRenderer.send('chat:start', payload),
    cancel: (requestId: string): void => ipcRenderer.send('chat:cancel', requestId),
    onChunk: (cb: (msg: { requestId: string; chunk: ChatChunk }) => void): (() => void) => {
      const handler = (_e: IpcRendererEvent, msg: { requestId: string; chunk: ChatChunk }) => cb(msg);
      ipcRenderer.on('chat:chunk', handler);
      return () => ipcRenderer.removeListener('chat:chunk', handler);
    },
  },
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    set: (s: Settings): Promise<{ ok: true } | { error: string }> =>
      ipcRenderer.invoke('settings:set', s),
    hasAnthropicKey: (): Promise<boolean> => ipcRenderer.invoke('settings:hasAnthropicKey'),
    setAnthropicKey: (key: string): Promise<{ ok: true } | { error: string }> =>
      ipcRenderer.invoke('settings:setAnthropicKey', { key }),
    testConnection: (p: {
      provider: 'ollama' | 'anthropic';
      ollamaUrl?: string;
      anthropicKey?: string;
    }): Promise<{ ok: boolean; detail: string }> => ipcRenderer.invoke('settings:testConnection', p),
    listOllamaModels: (p: { ollamaUrl: string }): Promise<{ models: string[] } | { error: string }> =>
      ipcRenderer.invoke('settings:listOllamaModels', p),
  },
  projects: {
    list: (): Promise<ProjectMeta[]> => ipcRenderer.invoke('projects:list'),
    open: (id: string): Promise<Project | null> => ipcRenderer.invoke('projects:open', id),
    save: (
      payload: { name: string; pattern: Pattern; song?: Song | null; id?: string },
    ): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> => ipcRenderer.invoke('projects:save', payload),
    delete: (id: string): Promise<{ ok: true } | { error: string }> => ipcRenderer.invoke('projects:delete', id),
  },
  session: {
    load: (): Promise<Session | null> => ipcRenderer.invoke('session:load'),
    save: (session: Session): Promise<void> => ipcRenderer.invoke('session:save', session),
    saveSync: (session: Session): { ok: true } | { error: string } => ipcRenderer.sendSync('session:saveSync', session),
  },
  samples: {
    import: (): Promise<{ id: string; name: string } | null> => ipcRenderer.invoke('samples:import'),
    read: (id: string): Promise<Uint8Array> => ipcRenderer.invoke('samples:read', id),
  },
  export: {
    saveWav: (
      payload: { bytes: Uint8Array; defaultName: string },
    ): Promise<{ ok: true; path: string } | { canceled: true } | { error: string }> =>
      ipcRenderer.invoke('export:saveWav', payload),
  },
} as const;

contextBridge.exposeInMainWorld('sideseek', api);

export type SideseekApi = typeof api;
