// Renders screenshots/ from the game's own staged scenes (shots.json), in headless Microsoft Edge
// driven over the DevTools protocol. Node 22+, standard library only (global WebSocket and fetch).
//   node tools/shoot.mjs [path-to-msedge]
import { spawn } from 'node:child_process';
import { createReadStream, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(fileURLToPath(new URL('..', import.meta.url)));
const gameRoot = join(repo, 'game');
const edge = process.argv[2] ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const WIDTH = 1280;
const HEIGHT = 800;
const DEBUG_PORT = 9341;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

function serveGame() {
  const server = createServer((request, response) => {
    let pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = resolve(join(gameRoot, normalize(pathname)));
    if (!file.startsWith(gameRoot + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(response);
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function pageSocketUrl() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      // Edge is still starting.
    }
    await sleep(100);
  }
  throw new Error('Edge did not open a debuggable page');
}

function connect(url) {
  const socket = new WebSocket(url);
  let nextId = 1;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { done, fail } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) fail(new Error(message.error.message));
      else done(message.result);
    }
  });
  const send = (method, params = {}) => new Promise((done, fail) => {
    const id = nextId++;
    pending.set(id, { done, fail });
    socket.send(JSON.stringify({ id, method, params }));
  });
  return new Promise((done) => socket.addEventListener('open', () => done({ send, close: () => socket.close() })));
}

async function main() {
  const shots = JSON.parse(readFileSync(join(repo, 'shots.json'), 'utf8'));
  const server = await serveGame();
  const port = server.address().port;
  const profile = mkdtempSync(join(tmpdir(), 'coldkeys-edge-'));
  const browser = spawn(edge, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--disable-extensions', '--hide-scrollbars', `--window-size=${WIDTH},${HEIGHT}`, 'about:blank'], { stdio: 'ignore' });
  try {
    const cdp = await connect(await pageSocketUrl());
    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    for (const shot of shots) {
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html${shot.query}` });
      let ready = false;
      for (let i = 0; i < 100 && !ready; i += 1) {
        await sleep(100);
        const { result } = await cdp.send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
        ready = result.value === true;
      }
      if (!ready) throw new Error(`${shot.name}: the scene never signalled ready`);
      const format = shot.name.endsWith('.jpg') ? 'jpeg' : 'png';
      const { data } = await cdp.send('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality: 90 } : {}) });
      const bytes = Buffer.from(data, 'base64');
      writeFileSync(join(repo, 'screenshots', shot.name), bytes);
      console.log(`${shot.name}: ${bytes.length} bytes`);
    }
    cdp.close();
  } finally {
    browser.kill();
    server.close();
    await sleep(500);
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    } catch {
      console.warn(`left the temporary Edge profile at ${profile} (still locked)`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
