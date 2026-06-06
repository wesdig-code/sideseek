import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { PresetScanResult } from '../shared/preset-schema';
import type { ChatChunk, Message } from '../shared/chat-schema';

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
} as const;

contextBridge.exposeInMainWorld('sideseek', api);

export type SideseekApi = typeof api;
