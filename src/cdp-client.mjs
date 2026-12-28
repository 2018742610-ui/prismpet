// PrismPet Standalone: Zero-Dependency Node 22 Native WebSocket CDP Client & Antigravity Discovery
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function getAntigravityDataDirs(opts = {}) {
  const platform = opts.platform || process.platform;
  const home = opts.homeDir || os.homedir();
  const env = opts.env || process.env;
  if (platform === 'darwin') {
    return [path.join(home, 'Library', 'Application Support', 'Antigravity')];
  }
  if (platform === 'win32') {
    const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return [path.join(appData, 'Antigravity')];
  }
  const xdg = env.XDG_CONFIG_HOME || path.join(home, '.config');
  return [path.join(xdg, 'Antigravity')];
}

export function isAntigravityVersionInfo(info, port) {
  if (!info || typeof info !== 'object') return false;
  const sig = `${String(info.Browser || '')} ${String(info['User-Agent'] || '')}`;
  if (/\bEdg\//i.test(sig) && !/\bAntigravity\b/i.test(sig)) return false;
  const wsUrl = String(info.webSocketDebuggerUrl || '').trim();
  if (!wsUrl) return false;
  try {
    const u = new URL(wsUrl);
    const hostOk = u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]';
    const portNum = u.port ? Number(u.port) : 80;
    return u.protocol === 'ws:' && hostOk && portNum === port && u.pathname.startsWith('/devtools/browser/');
  } catch {
    return false;
  }
}

export function isEligibleAntigravityTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '').trim();
  const title = String(target.title || '').trim();
  if (!url) return false;
  const low = url.toLowerCase();
  if (/^(?:devtools|data|about|chrome|chrome-extension|edge|blob|plugin):/.test(low)) return false;
  if (/^(?:untitled|launchpad)$/i.test(title) || /\/launchpad(?:\.html)?(?:[?#]|$)/i.test(low)) return false;
  if (low.startsWith('vscode-file://') || low.startsWith('app://')) return true;
  if (low.startsWith('file://')) return /workbench|antigravity/i.test(low) || /\bantigravity\b/i.test(title);
  const m = /^(https?):\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(\/[^?#]*)?(?:[?#]|$)/i.exec(url);
  if (!m) return false;
  const pathname = (m[3] || '/').toLowerCase();
  if (/^\/(?:viewer|sandbox|stream|api)(?:\/|$)/.test(pathname)) return false;
  if (/\bantigravity\b/i.test(title)) return true;
  return m[1].toLowerCase() === 'https' && (!title || /^127\.0\.0\.1(?::\d+)?/.test(title));
}

export function readDevToolsActivePort(dataDirs = getAntigravityDataDirs()) {
  for (const dir of dataDirs) {
    try {
      const p = path.join(dir, 'DevToolsActivePort');
      if (!fs.existsSync(p)) continue;
      const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const port = parseInt(lines[0] || '', 10);
      if (Number.isInteger(port) && port >= 1 && port <= 65535) {
        return { port, wsPath: lines[1] || '', file: p };
      }
    } catch {}
  }
  return null;
}

export async function fetchLoopbackJson(port, jsonPath, timeoutMs = 1500, fetchImpl = globalThis.fetch) {
  try {
    const res = await fetchImpl(`http://127.0.0.1:${port}${jsonPath}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function discoverAntigravityCdp(opts = {}) {
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const dataDirs = opts.dataDirs || getAntigravityDataDirs(opts);
  const candidates = [];

  if (Number.isInteger(opts.port) && opts.port > 0) candidates.push(opts.port);
  const envPort = parseInt(String(process.env.PRISMPET_CDP_PORT || ''), 10);
  if (Number.isInteger(envPort) && envPort > 0) candidates.push(envPort);
  const active = readDevToolsActivePort(dataDirs);
  if (active?.port) candidates.push(active.port);

  const tried = new Set();
  for (const port of candidates) {
    if (tried.has(port)) continue;
    tried.add(port);
    const info = await fetchLoopbackJson(port, '/json/version', 1200, fetchImpl);
    if (!isAntigravityVersionInfo(info, port)) continue;
    const rawTargets = await fetchLoopbackJson(port, '/json/list', 1800, fetchImpl);
    const targets = Array.isArray(rawTargets) ? rawTargets.filter(isEligibleAntigravityTarget) : [];
    const sig = `${String(info.Browser || '')} ${String(info['User-Agent'] || '')}`;
    if (/\bAntigravity\b/i.test(sig) || targets.length > 0) {
      return { port, browserWsUrl: info.webSocketDebuggerUrl, info, targets };
    }
  }
  return null;
}

export class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
    this.onClose = null;

    ws.addEventListener('message', (evt) => {
      let msg;
      try { msg = JSON.parse(typeof evt.data === 'string' ? evt.data : String(evt.data)); } catch { return; }
      if (msg.method) {
        for (const cb of (this.listeners.get(msg.method) || [])) {
          try { cb(msg.params); } catch {}
        }
        return;
      }
      const p = msg.id && this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    });

    const onEnd = (reason) => {
      if (this.closed) return;
      this.closed = true;
      for (const p of this.pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error(reason));
      }
      this.pending.clear();
      if (typeof this.onClose === 'function') {
        try { this.onClose(); } catch {}
      }
    };
    ws.addEventListener('close', () => onEnd('CDP connection closed'));
    ws.addEventListener('error', () => onEnd('CDP socket error'));
  }

  static connect(wsUrl, timeoutMs = 3000, WebSocketImpl = globalThis.WebSocket) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocketImpl(wsUrl);
      const timer = setTimeout(() => {
        try { ws.close(); } catch {}
        reject(new Error('CDP connect timeout'));
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(new CdpSession(ws)); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP connect failed')); }, { once: true });
    });
  }

  send(method, params = {}, timeoutMs = 5000) {
    if (this.closed) return Promise.reject(new Error('CDP connection closed'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timeout`));
      }, timeoutMs);
      if (typeof timer.unref === 'function') timer.unref();
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(cb);
  }

  close() {
    if (this.closed) return;
    try { this.ws.close(); } catch {}
  }
}
