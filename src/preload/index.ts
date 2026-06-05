import { contextBridge } from 'electron';

const api = {
  versions: {
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  },
} as const;

contextBridge.exposeInMainWorld('sideseek', api);

export type SideseekApi = typeof api;
