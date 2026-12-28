// PrismPet Standalone: Deterministic Runtime Bundle Builder & Teardown Compiler (0 eval, 0 deps)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeConfig } from './config.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT_DIR = path.resolve(HERE, '..');

export const RUNTIME_FILES = Object.freeze([
  'runtime/mascot-art-core.js',
  'runtime/mascot-roam-styles.js',
  'runtime/mascot-roam-view-clip.js',
  'runtime/mascot-roam-panes.js',
  'runtime/mascot-roam-media.js',
  'runtime/mascot-terrain-scanner.js',
  'runtime/mascot-roam-stack.js',
  'runtime/mascot-roam-physics.js',
  'runtime/mascot-brain-director.js',
  'runtime/mascot-roam-events.js',
  'runtime/mascot-roam-acts.js',
  'runtime/mascot-roam-client.js',
  'runtime/habitat-prop.js',
  'runtime/host-events-standalone.js',
  'runtime/mini-console.js',
  'runtime/standalone-bootstrap.js',
]);

export function serializeJsonForEval(val) {
  return JSON.stringify(val)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/<\//g, '<\\/');
}

export const TEARDOWN_EXPRESSION = `(() => {
  try {
    const w = typeof window !== 'undefined' ? window : globalThis;
    w.__prismPetStandalone?.destroy?.();
    if (w.__prismPetStandalone) delete w.__prismPetStandalone;
    document.querySelectorAll?.('[data-prismpet-standalone-owned="1"]')?.forEach?.((n) => n.remove?.());
    document.getElementById?.('prismpet-standalone-console-host')?.remove?.();
    document.documentElement?.removeAttribute?.('data-prismpet-standalone');
    return { ok: true, status: 'destroyed' };
  } catch (err) {
    return { ok: false, error: String(err?.message || err) };
  }
})()`;

const cache = new Map();

export function loadBundleParts(rootDir = DEFAULT_ROOT_DIR) {
  const absRoot = path.resolve(rootDir);
  const sources = [];
  const hasher = crypto.createHash('sha256');
  for (const rel of RUNTIME_FILES) {
    const full = path.join(absRoot, rel);
    const src = fs.readFileSync(full, 'utf8');
    hasher.update(rel);
    hasher.update('\0');
    hasher.update(src);
    sources.push(src);
  }
  const codeHash = hasher.digest('hex').slice(0, 16);
  const key = `${absRoot}:${codeHash}`;
  if (cache.has(key)) return cache.get(key);
  const combined = sources.join(';\n');
  const out = { codeHash, combined, bytes: Buffer.byteLength(combined, 'utf8') };
  cache.clear();
  cache.set(key, out);
  return out;
}

export function buildInjectExpression(rawCfg = {}, opts = {}) {
  const cfg = sanitizeConfig(rawCfg);
  if (!cfg.enabled || cfg.mascot === 'off' || cfg.mascotRoam === 'off') {
    return { expression: TEARDOWN_EXPRESSION, codeHash: 'off', enabled: false };
  }
  const rootDir = opts.rootDir || DEFAULT_ROOT_DIR;
  const { codeHash, combined } = loadBundleParts(rootDir);
  const cfgJson = serializeJsonForEval(cfg);
  const hashJson = serializeJsonForEval(codeHash);

  const expression = `(() => {
  try {
    if (typeof window !== 'undefined' && window.top && window !== window.top) {
      return { ok: false, status: 'skipped-subframe' };
    }
    const w = typeof window !== 'undefined' ? window : globalThis;
    const d = typeof document !== 'undefined' ? document : null;
    if (!d) return { ok: false, status: 'no-document' };
    const cfg = ${cfgJson};
    const targetHash = ${hashJson};

    // Mutual-exclusion guard: yield cleanly when full Obsidian Prism Ch30 is already live!
    if ((w.__agPrism || d.documentElement?.hasAttribute?.('data-ag-cs-style')) &&
        w.__agPrismMascotRoam && !w.__agPrismMascotRoam.__prismPetStandaloneOwned &&
        w.__agPrismMascotRoam.getStatus?.()?.status !== 'destroyed') {
      if (w.__prismPetStandalone) {
        try { w.__prismPetStandalone.destroy?.(); } catch {}
        try { delete w.__prismPetStandalone; } catch {}
      }
      return { ok: true, status: 'yielded-to-obsidian-prism', codeHash: targetHash };
    }

    const existing = w.__prismPetStandalone;
    if (existing && existing.__codeHash === targetHash && existing.getStatus?.()?.status !== 'destroyed') {
      existing.sync?.(cfg);
      return { ok: true, status: 'reused', codeHash: targetHash };
    }
    if (existing) {
      try { existing.destroy?.(); } catch {}
      try { delete w.__prismPetStandalone; } catch {}
    }

    (function () {
${combined}
    })();

    const factory = w.__prismPetStandaloneFactory || globalThis.__prismPetStandaloneFactory;
    if (!factory || typeof factory.createStandaloneApp !== 'function') {
      return { ok: false, status: 'missing-bootstrap' };
    }
    const mounted = factory.createStandaloneApp(Object.assign({}, cfg, { window: w, document: d }));
    if (mounted && mounted.status === 'yielded-to-obsidian-prism') {
      return { ok: true, status: 'yielded-to-obsidian-prism', codeHash: targetHash };
    }
    if (!mounted || mounted.ok === false) {
      return { ok: false, status: mounted?.status || 'mount-failed', codeHash: targetHash };
    }
    mounted.__codeHash = targetHash;
    w.__prismPetStandalone = mounted;
    return { ok: true, status: 'mounted', codeHash: targetHash };
  } catch (err) {
    return { ok: false, status: 'error', error: String(err && err.message || err).slice(0, 300) };
  }
})()`;

  return { expression, codeHash, enabled: true };
}
