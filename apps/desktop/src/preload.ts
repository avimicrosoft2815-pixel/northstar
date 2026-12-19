import { contextBridge, ipcRenderer } from "electron";

/**
 * Typed preload bridge — the ONLY surface the renderer gets.
 * No raw ipcRenderer, no shell, no filesystem, no generic send().
 */
const api = {
  getLocalStatus: (): Promise<{ helperAvailable: boolean; reason: string }> =>
    ipcRenderer.invoke("northstar:get-local-status"),
  openExternal: (url: string): Promise<boolean> =>
    ipcRenderer.invoke("northstar:open-external", url),
} as const;

contextBridge.exposeInMainWorld("northstar", api);
export type NorthstarBridge = typeof api;
