// PrismPet Standalone: Right-Corner Pixel Habitat Prop (.ag-v2-habitat-prop)
// Zero host DOM mutation (fixed overlay aligned flush to primary composer roof right edge),
// click toggles Recall/Roam, right-click opens the standalone Mini Console!
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.__prismPetHabitatProp = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__prismPetHabitatProp = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const PROP_MAP = Object.freeze({
    lamp: 'habLamp',
    lantern: 'habLantern',
    candle: 'habCandle',
    campfire: 'habCampfire',
    crystal: 'habCrystal',
    starjar: 'habStarjar',
    cactus: 'habCactus',
    hourglass: 'habHourglass',
    coffee: 'habCoffee',
    books: 'habBooks',
    vinyl: 'habVinyl',
  });

  function createStandaloneHabitatProp(opts = {}) {
    const win = opts.window || opts.win || (typeof window !== 'undefined' ? window : G);
    const doc = opts.document || opts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    if (!doc?.createElement) return null;

    const getArt = () => win?.__agPrismMascotArt || globalThis.__agPrismMascotArt || win?.__agDualMascotRig?.mascotArt || null;
    const getSt = () => win?.__agPrismMascotRoamStyles || globalThis.__agPrismMascotRoamStyles || null;
    const getVc = () => win?.__agPrismMascotRoamViewClip || globalThis.__agPrismMascotRoamViewClip || null;
    const getTr = () => win?.__agPrismMascotTerrain || globalThis.__agPrismMascotTerrain || null;

    const art = getArt();
    const styleTok = Symbol('prismpet-hab');
    art?.ensureHabitatStyle?.(doc, styleTok);

    const el = doc.createElement('div');
    el.className = 'ag-v2-habitat-prop';
    el.setAttribute('data-prismpet-standalone-owned', '1');
    el.setAttribute('data-ag-prism-mascot-roam-owned', '1');
    el.setAttribute('data-ag-no-i18n', '');
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '-1');
    el.style.position = 'fixed';
    el.style.width = '30px';
    el.style.height = '30px';
    el.style.left = '-9999px';
    el.style.top = '-9999px';
    el.style.display = 'none';
    el.style.pointerEvents = 'auto';
    el.style.cursor = 'pointer';
    el.style.zIndex = '26';

    const cv = doc.createElement('canvas');
    cv.width = 30;
    cv.height = 30;
    cv.style.width = '30px';
    cv.style.height = '30px';
    cv.style.display = 'block';
    cv.style.imageRendering = 'pixelated';
    cv.style.pointerEvents = 'none';
    el.appendChild(cv);
    const ctx = typeof cv.getContext === 'function' ? cv.getContext('2d') : null;
    (doc.body || doc.documentElement)?.appendChild?.(el);

    let destroyed = false;
    let modePref = String(opts.habitatProp || 'auto');
    let activeMode = 'candle';
    let tick = 0;

    function resolveMode(now) {
      const a = getArt();
      if (modePref && modePref !== 'auto' && PROP_MAP[modePref]) return modePref;
      if (typeof a?.resolveHabitatModeForTime === 'function') return a.resolveHabitatModeForTime(now, 0, 0);
      return 'candle';
    }

    function drawProp(now) {
      if (destroyed || !ctx) return;
      const a = getArt();
      if (!a?.PROPS || !a?.drawLayerSet) return;
      const m = resolveMode(now);
      if (m !== activeMode) {
        activeMode = m;
        el.setAttribute('data-habitat-mode', m);
        const lk = a.HABITAT_LIGHT_KIND?.[m];
        if (lk) el.setAttribute('data-habitat-light', lk);
        else el.removeAttribute('data-habitat-light');
      }
      const baseSpr = a.PROPS[PROP_MAP[m] || 'habCandle'];
      if (!baseSpr) return;
      // Subtle animated flicker on warm flame props (candle / campfire / lantern)
      let spr = baseSpr;
      if ((m === 'candle' || m === 'campfire') && (tick % 2 === 1) && Array.isArray(baseSpr.rows) && baseSpr.rows.length > 2) {
        const rows = baseSpr.rows.slice();
        rows[0] = rows[0].replace(/V/, 'Y');
        spr = { ...baseSpr, rows };
      }
      const dpr = Math.min(2, Number(win?.devicePixelRatio) || 1);
      const pw = Math.round(30 * dpr), ph = Math.round(30 * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, 30, 30);
      ctx.imageSmoothingEnabled = false;
      const wCols = Math.max(1, ...(spr.rows || []).map((r) => r.length));
      const hRows = Math.max(1, (spr.rows || []).length);
      const px = 3;
      const ox = Math.floor((10 - wCols) / 2);
      const oy = Math.max(0, 10 - hRows);
      a.drawLayerSet(ctx, ox, oy, px, a.PALETTES?.clawd || {}, [spr], null, dpr);
    }

    function syncPosition() {
      if (destroyed) return;
      const st = getSt(), vc = getVc(), tr = getTr();
      const setEl = st?.findVisibleSettingsModal?.(doc, win) || null;
      const occluded = Boolean(tr?.isMainWorkspaceOccluded?.(doc, win, { settingsEl: setEl }));
      const ovEl = setEl ? null : (vc?.findVisibleOverviewPanel?.(doc, win) || null);
      const comp = vc?.findActiveComposer?.(doc, win, ovEl) || null;
      const r = comp?.rect || null;
      if (!r || r.width < 140 || r.height < 24 || occluded) {
        el.style.display = 'none';
        el.hidden = true;
        return;
      }
      const x = Math.round(r.right - 46);
      const y = Math.round(r.top - 29);
      if (setEl && st?.inRect?.(x + 15, y + 15, st.safeRect(setEl), 6, 6)) {
        el.style.display = 'none';
        el.hidden = true;
        return;
      }
      el.hidden = false;
      el.style.display = 'block';
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    }

    const onContext = (ev) => {
      if (destroyed) return;
      ev.preventDefault?.();
      ev.stopPropagation?.();
      opts.onOpenConsole?.();
    };
    el.addEventListener('contextmenu', onContext);

    const posTimer = setInterval(() => {
      if (destroyed) return;
      tick++;
      syncPosition();
      if (!el.hidden) drawProp(Date.now());
    }, 360);
    if (typeof posTimer?.unref === 'function') posTimer.unref();

    const onResize = () => syncPosition();
    win?.addEventListener?.('resize', onResize, { passive: true });

    syncPosition();
    drawProp(Date.now());

    return {
      el,
      sync(nextCfg = {}) {
        if (destroyed) return;
        if (nextCfg.habitatProp !== undefined) modePref = String(nextCfg.habitatProp || 'auto');
        syncPosition();
        drawProp(Date.now());
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearInterval(posTimer);
        try { win?.removeEventListener?.('resize', onResize); } catch {}
        try { el.removeEventListener('contextmenu', onContext); } catch {}
        try { el.remove(); } catch {}
        try { getArt()?.releaseHabitatStyle?.(doc, styleTok); } catch {}
      },
    };
  }

  return { createStandaloneHabitatProp, PROP_MAP };
});
