// PrismPet Standalone Bootstrap: Coexistence Guard, RPC Bridge & Unified Lifecycle
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.__prismPetStandaloneFactory = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__prismPetStandaloneFactory = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  function isObsidianPrismCh30Active(win, doc) {
    try {
      const hasPrismHost = Boolean(win?.__agPrism || doc?.documentElement?.hasAttribute?.('data-ag-cs-style'));
      if (!hasPrismHost) return false;
      const roam = win?.__agPrismMascotRoam;
      return Boolean(roam && !roam.__prismPetStandaloneOwned && roam.getStatus?.()?.status !== 'destroyed');
    } catch { return false; }
  }

  function createStandaloneApp(bootOpts = {}) {
    const win = bootOpts.window || bootOpts.win || (typeof window !== 'undefined' ? window : G);
    const doc = bootOpts.document || bootOpts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return { ok: false, status: 'no-document' };

    // Coexistence safety guard: never mount duplicate pets when full Obsidian Prism Ch30 is already live!
    if (isObsidianPrismCh30Active(win, doc)) {
      return { ok: true, status: 'yielded-to-obsidian-prism' };
    }

    const gm = (k) => (win && win[k]) || globalThis[k];
    const roamFactory = gm('__agPrismMascotRoamFactory');
    if (typeof roamFactory !== 'function') return { ok: false, status: 'missing-roam-factory' };

    let cfg = {
      enabled: true,
      mascot: 'quad',
      mascotRoam: 'on',
      mascotRoamActivity: 'balanced',
      mascotBrain: 'auto',
      mascotBrainEndpoint: 'http://127.0.0.1:11434',
      mascotBrainModel: 'qwen3:4b',
      mascotRoamShortcut: 'Alt+Shift+M',
      consoleShortcut: 'Alt+Shift+P',
      habitatProp: 'auto',
      motionLevel: 'ultra',
      performanceMode: 'balanced',
      ignoreReducedMotion: false,
      language: 'auto',
      ...bootOpts,
    };

    // Bridge standalone CDP RPC (__prismPetStandaloneRpc) -> mascot-brain-director (__agPrismMascotRoamRpc)
    const pendingRpc = new Map();
    let rpcSeq = 1;
    const origResolve = win.__prismPetStandaloneResolve;
    const onStandaloneResolve = (id, payload) => {
      const e = pendingRpc.get(id);
      if (e) { pendingRpc.delete(id); clearTimeout(e.t); e.resolve(payload); return; }
      try { win.__agPrismMascotRoamResolve?.(id, payload); } catch {}
    };
    try { win.__prismPetStandaloneResolve = onStandaloneResolve; } catch {}
    if (!win.__agPrismMascotRoamRpc && typeof win.__prismPetStandaloneRpc === 'function') {
      try { win.__agPrismMascotRoamRpc = (raw) => win.__prismPetStandaloneRpc(raw); } catch {}
    }

    function callDaemonRpc(action, data = {}, timeoutMs = 4500) {
      const fn = win.__prismPetStandaloneRpc || globalThis.__prismPetStandaloneRpc;
      if (typeof fn !== 'function') return Promise.resolve({ ok: false, error: 'rpc_unavailable' });
      const reqId = 900000 + rpcSeq++;
      return new Promise((resolve) => {
        const t = setTimeout(() => { pendingRpc.delete(reqId); resolve({ ok: false, error: 'timeout' }); }, timeoutMs);
        pendingRpc.set(reqId, { resolve, t });
        try { fn(JSON.stringify({ reqId, action, ...data })); } catch (err) { pendingRpc.delete(reqId); clearTimeout(t); resolve({ ok: false, error: String(err?.message || err) }); }
      });
    }

    let destroyed = false;
    let miniConsole = null;
    const habitat = gm('__prismPetHabitatProp')?.createStandaloneHabitatProp?.({
      window: win,
      document: doc,
      habitatProp: cfg.habitatProp,
      onOpenConsole: () => miniConsole?.open?.(),
    }) || null;

    const roam = roamFactory({ ...cfg, window: win, document: doc });
    if (!roam) {
      habitat?.destroy?.();
      return { ok: false, status: 'roam-boot-failed' };
    }
    roam.__prismPetStandaloneOwned = true;
    try { win.__agPrismMascotRoam = roam; } catch {}

    const hostEvents = gm('__prismPetHostEvents')?.createStandaloneHostEvents?.({
      window: win,
      document: doc,
      getRoam: () => roam,
    }) || null;

    miniConsole = gm('__prismPetMiniConsole')?.createStandaloneMiniConsole?.({
      window: win,
      document: doc,
      getConfig: () => cfg,
      getRoam: () => roam,
      patchConfig(patchObj) {
        if (destroyed || !patchObj || typeof patchObj !== 'object') return;
        cfg = { ...cfg, ...patchObj };
        roam.sync?.(cfg);
        habitat?.sync?.(cfg);
        void callDaemonRpc('patch-config', { patch: patchObj });
      },
    }) || null;

    doc.documentElement?.setAttribute?.('data-prismpet-standalone', '1');

    const instance = {
      __prismPetStandaloneOwned: true,
      sync(nextCfg = {}) {
        if (destroyed) return;
        cfg = { ...cfg, ...nextCfg };
        roam.sync?.(cfg);
        habitat?.sync?.(cfg);
        miniConsole?.refresh?.();
      },
      toggleRecall: () => roam.toggleRecall?.(),
      recallToComposer: () => roam.recallToComposer?.(),
      releaseRoaming: () => roam.releaseRoaming?.(),
      openConsole: () => miniConsole?.open?.(),
      closeConsole: () => miniConsole?.close?.(),
      toggleConsole: () => miniConsole?.toggle?.(),
      getStatus: () => ({ standalone: true, ...(roam.getStatus?.() || {}) }),
      getDebugState: () => ({ standalone: true, ...(roam.getDebugState?.() || {}) }),
      destroy() {
        if (destroyed) return;
        destroyed = true;
        for (const [, e] of pendingRpc) { clearTimeout(e.t); e.resolve({ ok: false, error: 'destroyed' }); }
        pendingRpc.clear();
        miniConsole?.destroy?.();
        hostEvents?.destroy?.();
        habitat?.destroy?.();
        roam?.destroy?.();
        try { doc.documentElement?.removeAttribute?.('data-prismpet-standalone'); } catch {}
        try { if (win.__agPrismMascotRoam === roam) delete win.__agPrismMascotRoam; } catch {}
        try { if (win.__prismPetStandaloneResolve === onStandaloneResolve) win.__prismPetStandaloneResolve = origResolve; } catch {}
      },
    };
    return instance;
  }

  return { createStandaloneApp, isObsidianPrismCh30Active };
});
