const { app, BrowserWindow, dialog, Menu, shell } = require("electron");
const { fork } = require("node:child_process");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

let mainWindow;
let serverProcess;

function serverEntry() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "app-server", "server.js")
    : path.join(__dirname, "..", ".next", "standalone", "server.js");
}

function reservePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => resolve(address.port));
    });
  });
}

function waitForServer(url, timeout = 30000) {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const request = http.get(url, (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) resolve();
        else retry();
      });
      request.setTimeout(1000, () => request.destroy());
      request.on("error", retry);
    };
    const retry = () => {
      if (Date.now() - startedAt >= timeout) {
        reject(new Error("The local TypeFlow server did not start in time."));
      } else {
        setTimeout(check, 200);
      }
    };
    check();
  });
}

async function createWindow() {
  const port = await reservePort();
  const url = `http://127.0.0.1:${port}`;

  serverProcess = fork(serverEntry(), [], {
    execPath: process.execPath,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      HOSTNAME: "127.0.0.1",
      PORT: String(port),
    },
    stdio: "ignore",
    windowsHide: true,
  });

  await waitForServer(url);

  mainWindow = new BrowserWindow({
    title: "TypeFlow",
    width: 1440,
    height: 1000,
    minWidth: 900,
    minHeight: 700,
    backgroundColor: "#080c22",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    if (targetUrl.startsWith("https://")) void shell.openExternal(targetUrl);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (!targetUrl.startsWith(url)) event.preventDefault();
  });
  mainWindow.once("ready-to-show", () => {
    if (process.env.TYPEFLOW_SMOKE_TEST === "1") {
      setTimeout(() => app.quit(), 500);
    } else {
      mainWindow.show();
    }
  });
  await mainWindow.loadURL(url);
}

function stopServer() {
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
  serverProcess = undefined;
}

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) app.quit();
else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    try {
      await createWindow();
    } catch (error) {
      dialog.showErrorBox("TypeFlow could not start", error instanceof Error ? error.message : String(error));
      app.quit();
    }
  });

  app.on("before-quit", stopServer);
  app.on("window-all-closed", () => app.quit());
}
