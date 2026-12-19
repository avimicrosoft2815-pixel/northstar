import { app, BrowserWindow, ipcMain, shell } from "electron";
import path from "node:path";

/**
 * Northstar desktop main process — secure defaults throughout:
 * no Node in the renderer, context isolation, sandbox, no remote code,
 * navigation/window-open denied, IPC validated by sender + argument types.
 * The renderer talks only to the typed preload bridge (see preload.ts).
 */

let mainWindow: BrowserWindow | null = null;

function isTrustedSender(event: Electron.IpcMainInvokeEvent): boolean {
  const url = event.senderFrame?.url ?? "";
  return url.startsWith("file://");
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: "Northstar Workbench",
    backgroundColor: "#070B12",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      disableDialogs: true,
    },
  });

  const contents = mainWindow.webContents;
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) event.preventDefault();
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
  void contents.loadFile(path.join(__dirname, "..", "web", "index.html"));
}

function registerIpc(): void {
  ipcMain.handle("northstar:get-local-status", async (event: Electron.IpcMainInvokeEvent) => {
    if (!isTrustedSender(event)) throw new Error("untrusted IPC sender");
    // The local repository helper is not implemented in this slice.
    // When added: loopback-only ephemeral port, per-session token, origin checks, path allowlists.
    return { helperAvailable: false, reason: "local helper not enabled in this build" };
  });
  ipcMain.handle("northstar:open-external", async (event: Electron.IpcMainInvokeEvent, url: unknown) => {
    if (!isTrustedSender(event)) throw new Error("untrusted IPC sender");
    if (typeof url !== "string") throw new Error("url must be a string");
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") throw new Error("only https external links are allowed");
    await shell.openExternal(parsed.toString());
    return true;
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
