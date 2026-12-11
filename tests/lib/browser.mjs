// A small headless-Chrome driver for the tests.
// Talks to Chrome over the DevTools protocol with Node's built-in WebSocket,
// so no testing library needs to be installed.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findChrome() {
  const path = CHROME_PATHS.find((p) => p && existsSync(p));
  if (!path) throw new Error("Chrome not found. Set CHROME_PATH to your Chrome or Chromium executable.");
  return path;
}

// Starts Chrome and returns { page, close }.
export async function launchBrowser() {
  const profileDir = mkdtempSync(join(tmpdir(), "roomiz-chrome-"));
  const chrome = spawn(findChrome(), [
    "--headless=new",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profileDir,
    "--no-first-run",
    "--no-default-browser-check",
    "--window-size=1280,900",
    "about:blank"
  ], { stdio: "ignore" });

  // Chrome writes the port it picked into this file.
  const portFile = join(profileDir, "DevToolsActivePort");
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    await sleep(100);
    if (existsSync(portFile)) port = readFileSync(portFile, "utf8").split("\n")[0].trim();
  }
  if (!port) throw new Error("Chrome did not start");

  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = await connectPage(targets.find((t) => t.type === "page").webSocketDebuggerUrl);

  return {
    page,
    async close() {
      page.disconnect();
      chrome.kill();
      await sleep(300);
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  };
}

async function connectPage(wsUrl) {
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

  let nextId = 0;
  const waiting = new Map();
  const listeners = new Map();
  const errors = [];

  socket.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && waiting.has(msg.id)) {
      waiting.get(msg.id)(msg);
      waiting.delete(msg.id);
      return;
    }
    if (msg.method === "Runtime.exceptionThrown") {
      errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    }
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      errors.push(msg.params.args.map((a) => a.value ?? a.description).join(" "));
    }
    (listeners.get(msg.method) || []).forEach((fn) => fn(msg.params));
    listeners.delete(msg.method);
  };

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    waiting.set(id, (msg) => (msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result)));
    socket.send(JSON.stringify({ id, method, params }));
  });

  const once = (method) => new Promise((resolve) => {
    listeners.set(method, [...(listeners.get(method) || []), resolve]);
  });

  await send("Runtime.enable");
  await send("Page.enable");
  // confirm() would block a headless page: always answer "OK" and remember the question.
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: "window.confirm = (msg) => { window.lastConfirm = msg; return true; };"
  });

  const page = {
    // Uncaught errors and console.error() calls seen so far.
    errors,

    async goto(url) {
      const loaded = once("Page.loadEventFired");
      await send("Page.navigate", { url });
      await loaded;
    },

    reload() {
      return page.eval(() => location.href).then((url) => page.goto(url));
    },

    // Runs a function inside the page and returns its (JSON-able) result.
    // Arguments are passed as JSON: page.eval((a, b) => a + b, 1, 2)
    async eval(fn, ...args) {
      const expression = `(${fn})(...${JSON.stringify(args)})`;
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression, awaitPromise: true, returnByValue: true
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    },

    // Waits until fn() returns something truthy inside the page, and returns it.
    async waitFor(fn, { timeout = 5000, args = [] } = {}) {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        const value = await page.eval(fn, ...args);
        if (value) return value;
        await sleep(50);
      }
      throw new Error("Timed out waiting for: " + fn);
    },

    setViewport(width, height, mobile = false) {
      return send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    },

    disconnect() { socket.close(); }
  };
  return page;
}
