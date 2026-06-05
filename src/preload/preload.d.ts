import type { SideseekApi } from './index';

declare global {
  interface Window {
    sideseek: SideseekApi;
  }
}

export {};
