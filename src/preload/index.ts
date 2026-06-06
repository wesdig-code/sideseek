import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { PresetScanResult } from '../shared/preset-schema';
import type { ChatChunk, Message } from '../shared/chat-schema';
import type { Settings } from '../shared/settings-schema';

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
    start: (payload: { requestId: string; messages: Message[]; snapshot: string }): void =>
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
} as const;

contextBridge.exposeInMainWorld('sideseek', api);

export type SideseekApi = typeof api;
