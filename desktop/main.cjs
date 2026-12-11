const { app, BrowserWindow, dialog, Menu, shell, utilityProcess } = require("electron");
const { appendFileSync } = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

let mainWindow;
let serverProcess;
let serverExitCode = null;

const isSmokeTest = process.env.TYPEFLOW_SMOKE_TEST === "1";

const loadingPage = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>TypeFlow</title>
    <style>
      * { box-sizing: border-box; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; color: #f7f7ff;
        font-family: system-ui, sans-serif; background: radial-gradient(circle at 70% 10%, #281365, transparent 40%), #080c22; }
      main { text-align: center; }
      .logo { width: 74px; height: 74px; margin: auto; display: grid; place-items: center; border-radius: 22px;
        font-size: 46px; font-weight: 900; color: white; background: linear-gradient(135deg, #4f83ff, #a843ef);
        box-shadow: 0 0 45px #704cff88; }
      h1 { margin: 22px 0 8px; font-size: 30px; }
      p { color: #aeb8d9; }
      .dots { display: flex; justify-content: center; gap: 7px; margin-top: 24px; }
      i { width: 8px; height: 8px; border-radius: 50%; background: #8a5cff; animation: pulse 1s infinite alternate; }
      i:nth-child(2) { animation-delay: .2s; } i:nth-child(3) { animation-delay: .4s; }
      @keyframes pulse { to { opacity: .25; transform: translateY(-5px); } }
    </style>
  </head>
  <body><main><div class="logo">ϟ</div><h1>TypeFlow</h1><p>Preparing your typing workspace…</p><div class="dots"><i></i><i></i><i></i></div></main></body>
</html>`)}`;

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

function writeLog(message) {
  try {
    appendFileSync(
      path.join(app.getPath("userData"), "typeflow-startup.log"),
      `[${new Date().toISOString()}] ${message}\n`,
      "utf8",
    );
  } catch {
    // Logging must never prevent the application from starting.
  }
}

function waitForServer(url, timeout = 120000) {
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
      if (serverExitCode !== null) {
        reject(new Error(`The local TypeFlow server stopped with exit code ${serverExitCode}. See typeflow-startup.log in the TypeFlow app-data folder.`));
      } else if (Date.now() - startedAt >= timeout) {
        reject(new Error("The local TypeFlow server did not start in time. See typeflow-startup.log in the TypeFlow app-data folder."));
      } else {
        setTimeout(check, 200);
      }
    };
    check();
  });
}

async function createWindow() {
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
  mainWindow.once("ready-to-show", () => {
    if (!isSmokeTest) mainWindow.show();
  });
  await mainWindow.loadURL(loadingPage);

  const port = await reservePort();
  const url = `http://127.0.0.1:${port}`;
  const entry = serverEntry();
  serverExitCode = null;
  writeLog(`Starting bundled server from ${entry} on port ${port}.`);
  const serverEnvironment = {
    ...process.env,
    NODE_ENV: "production",
    HOSTNAME: "127.0.0.1",
    PORT: String(port),
  };
  delete serverEnvironment.ELECTRON_RUN_AS_NODE;
  serverProcess = utilityProcess.fork(entry, [], {
    cwd: path.dirname(entry),
    env: serverEnvironment,
    stdio: ["ignore", "pipe", "pipe"],
    serviceName: "TypeFlow server",
  });
  serverProcess.stdout?.on("data", (data) => writeLog(`server: ${String(data).trimEnd()}`));
  serverProcess.stderr?.on("data", (data) => writeLog(`server error: ${String(data).trimEnd()}`));
  serverProcess.once("spawn", () => writeLog("Server utility process spawned."));
  serverProcess.once("exit", (code) => {
    serverExitCode = code;
    writeLog(`Server utility process exited with code ${code}.`);
  });

  await waitForServer(url);
  writeLog("Bundled server is ready.");
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (!targetUrl.startsWith(url)) event.preventDefault();
  });
  await mainWindow.loadURL(url);
  writeLog("Application UI loaded.");
  if (isSmokeTest) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const interactive = await mainWindow.webContents.executeJavaScript(`
        (() => {
          const history = [...document.querySelectorAll('.top-nav button')]
            .find(button => button.textContent.includes('History'));
          if (!history) return false;
          history.click();
          return true;
        })()
      `);
      if (interactive) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const historyOpened = await mainWindow.webContents.executeJavaScript(
          "document.querySelector('.history-heading')?.textContent.includes('Practice history') === true",
        );
        if (historyOpened) {
          writeLog("Portable smoke test passed: dashboard and history navigation work.");
          app.quit();
          return;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error("The dashboard did not become interactive.");
  }
}

function stopServer() {
  if (serverProcess?.pid) serverProcess.kill();
  serverProcess = undefined;
}

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) app.quit();
else {
  app.setAppUserModelId("com.typeflow.desktop");
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    writeLog("=== TypeFlow startup ===");
    try {
      await createWindow();
    } catch (error) {
      writeLog(`Startup failed: ${error instanceof Error ? error.message : String(error)}`);
      if (isSmokeTest) {
        stopServer();
        app.exit(1);
        return;
      }
      dialog.showErrorBox("TypeFlow could not start", error instanceof Error ? error.message : String(error));
      app.quit();
    }
  });

  app.on("before-quit", stopServer);
  app.on("window-all-closed", () => app.quit());
}
