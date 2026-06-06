import { contextBridge, ipcRenderer } from 'electron';
import type { PresetScanResult } from '../shared/preset-schema';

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
} as const;

contextBridge.exposeInMainWorld('sideseek', api);

export type SideseekApi = typeof api;
