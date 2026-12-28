// PrismPet Standalone: Lean Background CDP Daemon (0 runtime deps, auto-attach, live config sync, RPC bridge)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConfigDir, getConfigPath, patchConfig, readConfig } from './config.mjs';
import { buildInjectExpression, DEFAULT_ROOT_DIR, serializeJsonForEval, TEARDOWN_EXPRESSION } from './bundle.mjs';
import { CdpSession, discoverAntigravityCdp } from './cdp-client.mjs';
import { createStandaloneBrainService } from './brain-service.mjs';

export const RPC_BINDING_NAME = '__prismPetStandaloneRpc';
const MAX_RPC_PAYLOAD_BYTES = 65536;
const ALLOWED_RPC_ACTIONS = new Set(['analyze', 'probe-models', 'test-connection', 'patch-config', 'get-config']);

export function isProcessAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try { process.kill(n, 0); return true; } catch (err) { return err?.code === 'EPERM'; }
}

export function readPidFile(configDir = '') {
  const p = path.join(getConfigDir(configDir), 'daemon.pid');
  try {
    const raw = fs.readFileSync(p, 'utf8').trim();
    const pid = parseInt(raw, 10);
    return Number.isInteger(pid) && pid > 0 ? pid : 0;
  } catch { return 0; }
}

export function writePidFile(configDir = '', pid = process.pid) {
  const dir = getConfigDir(configDir);
  fs.mkdirSync(dir, { recursive: true });
  const p = path.join(dir, 'daemon.pid');
  fs.writeFileSync(p, `${pid}\n`, { encoding: 'utf8', mode: 0o600 });
  return p;
}

export function removePidFile(configDir = '', expectPid = process.pid) {
  const p = path.join(getConfigDir(configDir), 'daemon.pid');
  try {
    if (expectPid && readPidFile(configDir) !== expectPid) return;
    fs.unlinkSync(p);
  } catch {}
}

export function createStandaloneDaemon(opts = {}) {
  const configDir = getConfigDir(opts.configDir || '');
  const rootDir = path.resolve(opts.rootDir || DEFAULT_ROOT_DIR);
  const discoverFn = opts.discoverCdp || discoverAntigravityCdp;
  const connectFn = opts.connectCdp || ((wsUrl) => CdpSession.connect(wsUrl, 3000));
  const brain = opts.brainService || createStandaloneBrainService();
  const pollMs = Math.max(250, Number(opts.pollIntervalMs) || 2500);
  const log = typeof opts.log === 'function' ? opts.log : () => {};

  const sessions = new Map(); // targetId -> { session, target, codeHash, docScriptId, mainCtxId }
  let running = false;
  let timer = null;
  let cfgWatcher = null;
  let cfgDebounce = null;
  let ticking = false;
  let lastPort = 0;

  async function evalExpr(session, expression, contextId = undefined) {
    const params = { expression, returnByValue: true, awaitPromise: false };
    if (typeof contextId === 'number') params.contextId = contextId;
    const res = await session.send('Runtime.evaluate', params, 5000);
    return res?.result?.value;
  }

  async function handleRpcCall(entry, rawPayload, executionContextId) {
    if (typeof rawPayload !== 'string' || Buffer.byteLength(rawPayload, 'utf8') > MAX_RPC_PAYLOAD_BYTES) return;
    if (entry.mainCtxId && typeof executionContextId === 'number' && executionContextId !== entry.mainCtxId) return;
    let parsed;
    try { parsed = JSON.parse(rawPayload); } catch { return; }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    const reqId = Number.isSafeInteger(parsed.reqId) ? parsed.reqId : Number.isSafeInteger(parsed.id) ? parsed.id : null;
    const act = String(parsed.action || '').trim();
    if (reqId === null || !ALLOWED_RPC_ACTIONS.has(act)) return;

    let result;
    try {
      if (act === 'get-config') {
        result = { ok: true, config: readConfig(configDir) };
      } else if (act === 'patch-config') {
        const next = patchConfig(parsed.patch || {}, configDir);
        result = { ok: true, config: next };
        void syncAllSessions(next);
      } else if (act === 'probe-models') {
        const cfg = readConfig(configDir);
        result = await brain.probeModels({ endpoint: parsed.endpoint || cfg.mascotBrainEndpoint });
      } else if (act === 'test-connection') {
        const cfg = readConfig(configDir);
        result = await brain.testConnection({
          endpoint: parsed.endpoint || cfg.mascotBrainEndpoint,
          model: parsed.model || cfg.mascotBrainModel,
        });
      } else {
        const cfg = readConfig(configDir);
        result = await brain.analyze({
          trigger: parsed.trigger,
          turns: parsed.turns,
          lines: parsed.lines,
          petKinds: parsed.petKinds,
          endpoint: parsed.endpoint || cfg.mascotBrainEndpoint,
          model: parsed.model || cfg.mascotBrainModel,
        });
      }
    } catch (err) {
      result = { ok: false, error: String(err?.message || err) };
    }

    if (entry.session.closed) return;
    const expr = `window.__prismPetStandaloneResolve?.(${reqId | 0}, ${serializeJsonForEval(result)})`;
    try { await evalExpr(entry.session, expr, executionContextId); } catch {}
  }

  async function attachTarget(target, cfg) {
    const tid = target.id || target.targetId || target.webSocketDebuggerUrl;
    if (!tid || sessions.has(tid)) return;
    let session;
    try {
      session = await connectFn(target.webSocketDebuggerUrl);
    } catch {
      return;
    }
    const entry = { session, target, codeHash: '', docScriptId: '', mainCtxId: null, status: 'attaching' };
    sessions.set(tid, entry);

    session.onClose = () => {
      if (sessions.get(tid) === entry) sessions.delete(tid);
    };

    try {
      await session.send('Runtime.enable', {}, 3000);
      await session.send('Page.enable', {}, 3000);
      session.on('Runtime.executionContextCreated', (p) => {
        const ctx = p?.context;
        if (ctx?.auxData?.isDefault && !ctx?.auxData?.frameId) entry.mainCtxId = ctx.id;
        else if (ctx?.auxData?.isDefault && entry.mainCtxId === null) entry.mainCtxId = ctx.id;
      });
      await session.send('Runtime.addBinding', { name: RPC_BINDING_NAME }, 3000);
      session.on('Runtime.bindingCalled', (params) => {
        if (params?.name === RPC_BINDING_NAME) {
          void handleRpcCall(entry, params.payload, params.executionContextId);
        }
      });
      await deliverToEntry(entry, cfg);
    } catch (err) {
      log(`attach failed (${tid}): ${err?.message || err}`);
      session.close();
      sessions.delete(tid);
    }
  }

  async function deliverToEntry(entry, cfg) {
    if (!entry || entry.session.closed) return;
    const built = buildInjectExpression(cfg, { rootDir });
    if (entry.docScriptId && entry.codeHash !== built.codeHash) {
      try { await entry.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: entry.docScriptId }, 2000); } catch {}
      entry.docScriptId = '';
    }
    if (built.enabled && !entry.docScriptId) {
      try {
        const added = await entry.session.send('Page.addScriptToEvaluateOnNewDocument', { source: built.expression }, 3000);
        entry.docScriptId = added?.identifier || '';
      } catch {}
    }
    const res = await evalExpr(entry.session, built.expression);
    entry.codeHash = built.codeHash;
    entry.status = res?.status || (built.enabled ? 'mounted' : 'off');
    return res;
  }

  async function syncAllSessions(cfgOverride = null) {
    const cfg = cfgOverride || readConfig(configDir);
    const list = [...sessions.values()];
    for (const entry of list) {
      if (entry.session.closed) continue;
      try { await deliverToEntry(entry, cfg); } catch {}
    }
  }

  async function tick() {
    if (!running || ticking) return;
    ticking = true;
    try {
      const cfg = readConfig(configDir);
      const disc = await discoverFn(opts.discoverOpts || {});
      if (!disc || !disc.port) {
        lastPort = 0;
        return;
      }
      lastPort = disc.port;
      const liveIds = new Set();
      for (const t of (disc.targets || [])) {
        const tid = t.id || t.targetId || t.webSocketDebuggerUrl;
        if (!tid) continue;
        liveIds.add(tid);
        if (!sessions.has(tid)) {
          await attachTarget(t, cfg);
        } else {
          const entry = sessions.get(tid);
          const built = buildInjectExpression(cfg, { rootDir });
          if (entry && entry.codeHash !== built.codeHash) {
            await deliverToEntry(entry, cfg);
          }
        }
      }
      for (const [tid, entry] of sessions.entries()) {
        if (!liveIds.has(tid)) {
          entry.session.close();
          sessions.delete(tid);
        }
      }
    } catch (err) {
      log(`tick error: ${err?.message || err}`);
    } finally {
      ticking = false;
    }
  }

  function startConfigWatch() {
    const cfgPath = getConfigPath(configDir);
    const dir = path.dirname(cfgPath);
    try {
      fs.mkdirSync(dir, { recursive: true });
      cfgWatcher = fs.watch(dir, (_ev, filename) => {
        if (filename && filename !== 'config.json') return;
        clearTimeout(cfgDebounce);
        cfgDebounce = setTimeout(() => { void syncAllSessions(); }, 120);
      });
      if (typeof cfgWatcher.unref === 'function') cfgWatcher.unref();
    } catch {}
  }

  async function start({ writePid = true } = {}) {
    if (running) return;
    running = true;
    if (writePid) writePidFile(configDir, process.pid);
    startConfigWatch();
    await tick();
    timer = setInterval(() => { void tick(); }, pollMs);
    if (typeof timer.unref === 'function') timer.unref();
  }

  async function stop({ teardown = false, cleanPid = true } = {}) {
    running = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (cfgDebounce) { clearTimeout(cfgDebounce); cfgDebounce = null; }
    if (cfgWatcher) { try { cfgWatcher.close(); } catch {} cfgWatcher = null; }
    for (const entry of sessions.values()) {
      if (teardown && !entry.session.closed) {
        try { await evalExpr(entry.session, TEARDOWN_EXPRESSION); } catch {}
      }
      entry.session.close();
    }
    sessions.clear();
    brain.dispose?.();
    if (cleanPid) removePidFile(configDir, process.pid);
  }

  function getStatus() {
    return {
      running,
      pid: process.pid,
      cdpPort: lastPort,
      configDir,
      attachedWindows: [...sessions.values()].map((e) => ({
        id: e.target.id || '',
        title: e.target.title || '',
        status: e.status,
        codeHash: e.codeHash,
      })),
    };
  }

  return { start, stop, tick, syncAllSessions, getStatus };
}

// Direct CLI execution entrypoint (`node src/daemon.mjs`)
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const cfgDir = getConfigDir();
  const existingPid = readPidFile(cfgDir);
  if (existingPid && existingPid !== process.pid && isProcessAlive(existingPid)) {
    process.exit(0);
  }
  const logFile = path.join(cfgDir, 'daemon.log');
  const writeLog = (msg) => {
    try {
      fs.mkdirSync(cfgDir, { recursive: true });
      fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${msg}\n`);
    } catch {}
  };
  const daemon = createStandaloneDaemon({ configDir: cfgDir, log: writeLog });
  const shutdown = async () => {
    await daemon.stop({ teardown: false, cleanPid: true });
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  writeLog(`PrismPet Standalone daemon starting (PID ${process.pid})`);
  void daemon.start({ writePid: true });
}
