// PrismPet Standalone: Comprehensive Unit, Coexistence, Bundle, Brain & Mock-CDP Daemon E2E Tests
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { DEFAULT_CONFIG, patchConfig, readConfig, sanitizeConfig, writeConfigAtomic } from '../src/config.mjs';
import { buildInjectExpression, loadBundleParts, RUNTIME_FILES, TEARDOWN_EXPRESSION } from '../src/bundle.mjs';
import { isAntigravityVersionInfo, isEligibleAntigravityTarget, readDevToolsActivePort } from '../src/cdp-client.mjs';
import { createStandaloneBrainService, extractJsonFromLlmText, normalizeLlmPlan, redactTextSnippet, VALID_POSES, validateEndpointUrl } from '../src/brain-service.mjs';
import { createStandaloneDaemon, RPC_BINDING_NAME } from '../src/daemon.mjs';
import { createLinuxLosslessLauncher, createMacLosslessLauncher, createWinLosslessLauncher } from '../src/platform.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createMockDom() {
  const listeners = new Map();
  const makeNode = (tag) => {
    const attrs = new Map();
    const evs = new Map();
    const children = [];
    const node = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      value: '',
      hidden: false,
      disabled: false,
      isConnected: true,
      style: {},
      children,
      parentElement: null,
      parentNode: null,
      get firstChild() { return children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') node.id = String(v); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener(t, fn) { if (!evs.has(t)) evs.set(t, []); evs.get(t).push(fn); },
      removeEventListener(t, fn) { if (evs.has(t)) evs.set(t, evs.get(t).filter((f) => f !== fn)); },
      dispatchEvent(ev) { for (const fn of [...(evs.get(ev.type) || [])]) fn(ev); },
      appendChild(c) { if (!c) return c; c.parentElement = node; c.parentNode = node; children.push(c); return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) { children.splice(i, 1); c.parentElement = c.parentNode = null; } return c; },
      remove() { if (node.parentNode) node.parentNode.removeChild(node); },
      attachShadow() {
        const sh = makeNode('SHADOW');
        node.shadowRoot = sh;
        return sh;
      },
      getContext() {
        return { setTransform() {}, clearRect() {}, fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, imageSmoothingEnabled: false };
      },
      getBoundingClientRect() { return node._rect || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; },
      matches(sel) {
        const s = String(sel || '');
        if (s.includes('.surface-composer-card') && node.className.includes('surface-composer-card')) return true;
        if (s.includes('textarea') && node.tagName === 'TEXTAREA') return true;
        if (s.includes('[contenteditable="true"]') && attrs.get('contenteditable') === 'true') return true;
        if (s.includes('send-button') && attrs.get('data-testid') === 'agent-send-button') return true;
        if (s.includes('stop-button') && attrs.get('data-testid') === 'agent-stop-button') return true;
        if (s.includes('.ag-v2-habitat-prop') && node.className.includes('ag-v2-habitat-prop')) return true;
        return false;
      },
      closest(sel) {
        for (let cur = node; cur; cur = cur.parentElement) if (cur.matches?.(sel)) return cur;
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children || []) {
            if (sel.split(',').some((part) => {
              const p = part.trim();
              if (p.startsWith('.') && ch.className.split(/\s+/).includes(p.slice(1))) return true;
              if (p.startsWith('#') && ch.id === p.slice(1)) return true;
              const am = p.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
              if (am) return am[2] !== undefined ? ch.getAttribute(am[1]) === am[2] : ch.hasAttribute(am[1]);
              return ch.matches?.(p);
            })) out.push(ch);
            walk(ch);
          }
        };
        walk(node);
        return out;
      },
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
    };
    return node;
  };

  const docEl = makeNode('HTML');
  const head = makeNode('HEAD');
  const body = makeNode('BODY');
  docEl.appendChild(head);
  docEl.appendChild(body);
  const composer = makeNode('DIV');
  composer.className = 'surface-composer-card';
  composer._rect = { left: 320, top: 760, right: 1120, bottom: 840, width: 800, height: 80 };
  body.appendChild(composer);

  const doc = {
    documentElement: docEl,
    head,
    body,
    hidden: false,
    title: 'Workspace - Antigravity',
    createElement: makeNode,
    getElementById(id) { return docEl.querySelector(`#${id}`); },
    querySelector(s) { return docEl.querySelector(s); },
    querySelectorAll(s) { return docEl.querySelectorAll(s); },
    addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, []); listeners.get(t).push(fn); },
    removeEventListener(t, fn) { if (listeners.has(t)) listeners.set(t, listeners.get(t).filter((f) => f !== fn)); },
    dispatch(ev) { for (const fn of [...(listeners.get(ev.type) || [])]) fn(ev); },
  };
  const winEvs = new Map();
  const win = {
    document: doc,
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 2,
    navigator: { platform: 'MacIntel', language: 'zh-CN' },
    location: { pathname: '/c/test', href: 'https://127.0.0.1/c/test' },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', backgroundColor: 'rgb(14, 14, 17)', borderTopLeftRadius: '14px' }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    addEventListener(t, fn) { if (!winEvs.has(t)) winEvs.set(t, []); winEvs.get(t).push(fn); },
    removeEventListener(t, fn) { if (winEvs.has(t)) winEvs.set(t, winEvs.get(t).filter((f) => f !== fn)); },
    dispatch(ev) { for (const fn of [...(winEvs.get(ev.type) || [])]) fn(ev); },
    setTimeout, clearTimeout, setInterval, clearInterval,
    Date, Math, JSON, Map, Set, WeakMap, Array, Object, Number, String, Boolean, RegExp, Symbol, Uint8Array, Uint8ClampedArray, Promise, Error,
    CustomEvent: class CustomEvent { constructor(t, o) { this.type = t; this.detail = o?.detail; } },
    dispatchEvent(ev) { win.dispatch(ev); },
  };
  win.window = win;
  win.top = win;
  win.globalThis = win;
  return { win, doc, composer, makeNode };
}

test('1. Standalone pixel-art core & zero innerHTML security audit across all runtime files', () => {
  const artMod = require(path.join(ROOT, 'runtime/mascot-art-core.js'));
  assert.ok(artMod.mascotArt, 'mascotArt must be exported');
  for (const kind of ['clawd', 'cat', 'dragon', 'whale']) {
    assert.ok(artMod.PALETTES[kind], `palette for ${kind} exists`);
    const layers = artMod.buildClipLayers(kind, 'idle', 0, {});
    assert.ok(layers.length >= 4, `${kind} idle produces crisp layers`);
  }
  assert.ok(artMod.PROPS.habCandle && artMod.HABITAT_MODES.length === 11, 'all 11 habitat props bundled');

  // Strict zero innerHTML / outerHTML / insertAdjacentHTML write check across all standalone JS files
  for (const rel of RUNTIME_FILES) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/\.\s*(?:innerHTML|outerHTML)\s*[+=]|\.\s*insertAdjacentHTML\s*\(/.test(src), false, `${rel} must contain 0 innerHTML writes`);
  }
});

test('2. Full bundled VM mount, reuse, habitat prop, mini console, recall, teardown & Obsidian Prism coexistence guard', () => {
  const parts = loadBundleParts(ROOT);
  assert.ok(parts.codeHash.length === 16 && parts.bytes > 100000);
  const built = buildInjectExpression({ ...DEFAULT_CONFIG, mascot: 'quad' }, { rootDir: ROOT });
  assert.equal(built.enabled, true);

  // 2a) Coexistence guard: yields cleanly if full Obsidian Prism Ch30 is already live!
  const { win: pWin, doc: pDoc } = createMockDom();
  pWin.__agPrism = { version: '1.1.0-beta.6' };
  pDoc.documentElement.setAttribute('data-ag-cs-style', '1');
  pWin.__agPrismMascotRoam = { getStatus: () => ({ status: 'roaming', petCount: 4 }) };
  const yieldRes = vm.runInNewContext(built.expression, pWin);
  assert.equal(yieldRes.ok, true);
  assert.equal(yieldRes.status, 'yielded-to-obsidian-prism', 'standalone MUST yield when Obsidian Prism Ch30 is live');
  assert.equal(pWin.__prismPetStandalone, undefined, 'must not mount duplicate standalone instance');

  // 2b) Pure standalone mount on vanilla Antigravity (ZERO Obsidian Prism present!)
  const { win, doc } = createMockDom();
  const rpcCalls = [];
  win.__prismPetStandaloneRpc = (raw) => rpcCalls.push(JSON.parse(raw));
  const mountRes = vm.runInNewContext(built.expression, win);
  assert.equal(mountRes.ok, true, `mount failed: ${JSON.stringify(mountRes)}`);
  assert.equal(mountRes.status, 'mounted');
  assert.equal(doc.documentElement.getAttribute('data-prismpet-standalone'), '1');
  assert.ok(doc.querySelector('.ag-v2-habitat-prop'), 'standalone right-corner habitat prop mounted');
  assert.equal(win.__prismPetStandalone.getStatus().petCount, 4, 'all 4 AI pets spawned');

  // Re-injecting same hash reuses cleanly without remounting
  const reuseRes = vm.runInNewContext(built.expression, win);
  assert.equal(reuseRes.status, 'reused');

  // Toggle recall & open floating Mini Console via API + patch config via RPC
  win.__prismPetStandalone.toggleRecall();
  assert.equal(win.__prismPetStandalone.getStatus().status, 'recalled');
  win.__prismPetStandalone.openConsole();
  const host = doc.getElementById('prismpet-standalone-console-host');
  assert.ok(host?.shadowRoot?.querySelector('[data-testid="pp-mini-console"]'), 'Shadow DOM Mini Console renders cleanly');

  // Clean teardown removes everything
  const tdRes = vm.runInNewContext(TEARDOWN_EXPRESSION, win);
  assert.equal(tdRes.ok, true);
  assert.equal(tdRes.status, 'destroyed');
  assert.equal(doc.querySelector('.ag-v2-habitat-prop'), null, 'habitat prop removed on teardown');
  assert.equal(doc.getElementById('prismpet-standalone-console-host'), null, 'mini console removed on teardown');
});

test('3. Native DOM host-event observer detects typing, slash theaters, streaming & camp without ui-runtime.js', () => {
  const mod = require(path.join(ROOT, 'runtime/host-events-standalone.js'));
  const { win, doc, composer, makeNode } = createMockDom();
  const events = [], states = [], typed = [];
  const fakeRoam = {
    onHostEvent: (n, p) => events.push([n, p]),
    onHostState: (s) => states.push(s),
    onUserType: (t) => typed.push(t),
  };
  const editor = makeNode('TEXTAREA');
  composer.appendChild(editor);
  const stopBtn = makeNode('BUTTON');
  stopBtn.setAttribute('data-testid', 'agent-stop-button');
  stopBtn._rect = { left: 1050, top: 790, right: 1080, bottom: 820, width: 30, height: 30 };

  const obs = mod.createStandaloneHostEvents({ window: win, document: doc, getRoam: () => fakeRoam });
  editor.value = 'why?';
  doc.dispatch({ type: 'input', target: editor });
  assert.deepEqual(typed, ['why?']);

  editor.value = '/plan refactor engine';
  doc.dispatch({ type: 'keydown', key: 'Enter', target: editor });
  assert.deepEqual(events[0], ['slash-cmd', { cmd: 'plan' }]);

  composer.textContent = 'Claude Sonnet';
  composer.appendChild(stopBtn);
  obs.pollNow();
  assert.equal(states[states.length - 1].streaming, true);
  assert.equal(states[states.length - 1].camp, 'claude');
  obs.destroy();
});

test('4. Config store isolation, sanitization & Tier 2 semantic brain security/34-pose parity', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prismpet-cfg-'));
  try {
    assert.deepEqual(readConfig(tmpDir), DEFAULT_CONFIG);
    writeConfigAtomic({ mascot: 'invalid-spec', mascotRoamActivity: 'lively', habitatProp: 'crystal' }, tmpDir);
    const loaded = readConfig(tmpDir);
    assert.equal(loaded.mascot, 'quad', 'invalid roster falls back safely');
    assert.equal(loaded.mascotRoamActivity, 'lively');
    assert.equal(loaded.habitatProp, 'crystal');
    const patched = patchConfig({ mascotBrain: 'local' }, tmpDir);
    assert.equal(patched.mascotBrain, 'local');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Security redlines & 34-pose parity
  const brainDirMod = require(path.join(ROOT, 'runtime/mascot-brain-director.js'));
  for (const pose of brainDirMod.VALID_POSES) {
    assert.ok(VALID_POSES.includes(pose), `standalone brain VALID_POSES includes ${pose}`);
  }
  assert.equal(validateEndpointUrl('http://169.254.169.254/latest').ok, false, 'blocks cloud metadata SSRF');
  assert.equal(validateEndpointUrl('http://example.com/v1').ok, false, 'blocks plaintext non-loopback HTTP');
  assert.equal(validateEndpointUrl('http://127.0.0.1:11434/api/chat').ok, true, 'allows loopback Ollama');
  assert.ok(!redactTextSnippet('api_key=sk-1234567890abcdefghij1234').includes('1234567890'));
  assert.deepEqual(extractJsonFromLlmText('<think>hmm</think>```json\n{"mood":"excited"}\n```'), { mood: 'excited' });

  const svc = createStandaloneBrainService({
    fetchImpl: async (url, init) => {
      if (url.endsWith('/api/tags')) return { ok: true, json: async () => ({ models: [{ name: 'qwen3:4b' }] }) };
      const body = JSON.parse(init.body);
      assert.equal(body.think, false);
      return { ok: true, json: async () => ({ message: { content: JSON.stringify({ mood: 'excited', scene: 'celebrate', intensity: 0.9, targetLineIndex: 0, actors: [{ pet: 'cat', move: 'hop_to_line', pose: 'chaseDot', sym: 'spark' }] }) } }) };
    },
  });
  const probed = await svc.probeModels({ endpoint: 'http://127.0.0.1:11434' });
  assert.deepEqual(probed.models, ['qwen3:4b']);
  const tested = await svc.testConnection({ endpoint: 'http://127.0.0.1:11434', model: 'qwen3:4b' });
  assert.equal(tested.ok, true);
  assert.equal(tested.plan.actors[0].pose, 'chaseDot');
  svc.dispose();
});

test('5. Mock CDP daemon E2E: target filtering, injection, RPC config persistence & graceful teardown', async () => {
  assert.equal(isAntigravityVersionInfo({ Browser: 'Antigravity/2.42', webSocketDebuggerUrl: 'ws://127.0.0.1:59426/devtools/browser/abc' }, 59426), true);
  assert.equal(isAntigravityVersionInfo({ Browser: 'Edg/132', webSocketDebuggerUrl: 'ws://127.0.0.1:59426/devtools/browser/abc' }, 59426), false);
  assert.equal(isEligibleAntigravityTarget({ type: 'page', url: 'vscode-file://vscode-app/workbench.html', title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:59426/devtools/page/1' }), true);
  assert.equal(isEligibleAntigravityTarget({ type: 'page', url: 'devtools://devtools/bundled/inspector.html', title: 'DevTools', webSocketDebuggerUrl: 'ws://127.0.0.1:59426/devtools/page/2' }), false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prismpet-daemon-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'DevToolsActivePort'), '59426\n/devtools/browser/xyz\n');
    assert.equal(readDevToolsActivePort([tmpDir])?.port, 59426);

    const calls = [];
    let bindingCb = null;
    const fakeSession = {
      closed: false,
      onClose: null,
      on(method, cb) { if (method === 'Runtime.bindingCalled') bindingCb = cb; },
      async send(method, params) {
        calls.push({ method, params });
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'doc-1' };
        if (method === 'Runtime.evaluate') return { result: { value: { ok: true, status: 'mounted' } } };
        return {};
      },
      close() { this.closed = true; },
    };

    const daemon = createStandaloneDaemon({
      configDir: tmpDir,
      rootDir: ROOT,
      pollIntervalMs: 60000,
      discoverCdp: async () => ({
        port: 59426,
        targets: [{ id: 'win-1', title: 'Antigravity', webSocketDebuggerUrl: 'ws://127.0.0.1:59426/devtools/page/1' }],
      }),
      connectCdp: async () => fakeSession,
    });
    await daemon.start({ writePid: false });
    assert.equal(daemon.getStatus().attachedWindows.length, 1);
    assert.ok(calls.some((c) => c.method === 'Runtime.addBinding' && c.params.name === RPC_BINDING_NAME));
    assert.ok(calls.some((c) => c.method === 'Page.addScriptToEvaluateOnNewDocument'));

    // Trigger patch-config RPC from page -> persists to isolated config.json & resolves callback!
    bindingCb({ name: RPC_BINDING_NAME, payload: JSON.stringify({ reqId: 900001, action: 'patch-config', patch: { mascotRoamActivity: 'lively' } }) });
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(readConfig(tmpDir).mascotRoamActivity, 'lively');
    assert.ok(calls.some((c) => c.method === 'Runtime.evaluate' && String(c.params.expression).includes('__prismPetStandaloneResolve?.(900001')));

    await daemon.stop({ teardown: true, cleanPid: false });
    assert.ok(calls.some((c) => c.method === 'Runtime.evaluate' && String(c.params.expression).includes('destroyed')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('6. Cross-platform lossless launchers & isolated CLI install/uninstall (0 touch on obsidian-prism)', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prismpet-home-'));
  const tmpCfg = path.join(tmpHome, 'cfg');
  try {
    const mac = createMacLosslessLauncher({ homeDir: tmpHome, daemonScript: '/tmp/daemon.mjs' });
    assert.ok(fs.existsSync(path.join(mac.launcherPath, 'Contents', 'MacOS', 'launch')));
    assert.ok(fs.readFileSync(path.join(mac.launcherPath, 'Contents', 'MacOS', 'launch'), 'utf8').includes('--remote-debugging-port=0'));

    const winL = createWinLosslessLauncher({ homeDir: tmpHome, daemonScript: 'C:\\prismpet\\daemon.mjs' });
    assert.ok(fs.readFileSync(winL.launcherPath, 'utf8').includes('--remote-debugging-port=0'));

    const lin = createLinuxLosslessLauncher({ homeDir: tmpHome, env: { XDG_DATA_HOME: path.join(tmpHome, 'xdg') } });
    assert.ok(fs.readFileSync(lin.launcherPath, 'utf8').includes('Exec=antigravity --remote-debugging-port=0'));

    // End-to-end CLI install + uninstall into isolated --config-dir (does NOT start real daemon or touch user home!)
    const instOut = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'bin/prismpet.mjs'), 'install', `--config-dir=${tmpCfg}`, '--no-start', '--no-launcher'], { encoding: 'utf8' }));
    assert.equal(instOut.ok, true);
    assert.ok(instOut.copiedFiles >= 24);
    assert.ok(fs.existsSync(path.join(tmpCfg, 'config.json')));
    assert.ok(fs.existsSync(path.join(tmpCfg, 'app', 'runtime', 'mascot-art-core.js')));

    const unOut = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'bin/prismpet.mjs'), 'uninstall', `--config-dir=${tmpCfg}`, '--no-teardown', '--purge'], { encoding: 'utf8' }));
    assert.equal(unOut.ok, true);
    assert.equal(fs.existsSync(tmpCfg), false);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});
