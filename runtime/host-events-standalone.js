// PrismPet Standalone: Native Antigravity DOM Host-Event Observer
// Directly detects typing, Enter/send, slash commands, streaming & completion with ZERO ui-runtime.js dependency!
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.__prismPetHostEvents = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__prismPetHostEvents = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const SLASH_RE = /^\/(plan|goal|boost|teamwork|swarm|browser|compact|schedule|grill-me|learn)(?:\s|$)/i;
  const STOP_BTN_SEL = [
    'button[aria-label*="Stop" i]',
    'button[aria-label*="Cancel" i]',
    'button[aria-label*="停止"]',
    'button[aria-label*="中断"]',
    '[data-testid*="stop-button" i]',
    '[data-testid*="cancel-button" i]',
    '[data-testid="agent-stop-button"]',
  ].join(',');
  const SEND_BTN_SEL = [
    'button[aria-label*="Send" i]',
    'button[aria-label*="发送"]',
    '[data-testid*="send-button" i]',
    '[data-testid="agent-send-button"]',
  ].join(',');
  const COMP_SEL = '.surface-composer-card, .agy-composer, [data-testid="agent-input-box"]';
  const ED_SEL = '[contenteditable="true"], textarea';

  function detectCampFromDom(doc) {
    try {
      const comp = doc?.querySelector?.(COMP_SEL);
      const txt = String(comp?.textContent || '').toLowerCase();
      if (/\bclaude\b|sonnet|opus|haiku/.test(txt)) return 'claude';
      if (/\bdeepseek\b/.test(txt)) return 'deepseek';
      if (/\bgpt\b|openai|\bo3\b|\bo4\b|codex/.test(txt)) return 'gpt';
      if (/\bgemini\b|neon|carbon|hydrogen|helium|antigravity/.test(txt)) return 'gemini';
    } catch {}
    return 'gemini';
  }

  function detectStreamingFromDom(doc, win) {
    try {
      const attr = doc?.documentElement?.getAttribute?.('data-ag-cs-stream-active');
      if (attr === '1') return true;
      const btns = doc?.querySelectorAll?.(STOP_BTN_SEL) || [];
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        if (!b || b.hidden || b.disabled) continue;
        const r = b.getBoundingClientRect?.();
        if (r && r.width >= 12 && r.height >= 12) {
          const cs = win?.getComputedStyle?.(b);
          if (!cs || (cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05)) return true;
        }
      }
    } catch {}
    return false;
  }

  function readEditorText(el) {
    if (!el) return '';
    return String(el.value !== undefined ? el.value : (el.innerText || el.textContent || '')).trim();
  }

  function createStandaloneHostEvents(opts = {}) {
    const win = opts.window || opts.win || (typeof window !== 'undefined' ? window : G);
    const doc = opts.document || opts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    const getRoam = typeof opts.getRoam === 'function' ? opts.getRoam : () => null;
    if (!doc) return null;

    let destroyed = false;
    let lastStreaming = false;
    let lastCamp = 'gemini';
    let lastDraft = '';
    let lastSendAt = 0;

    function fireSend(rawText) {
      const now = Date.now();
      if (now - lastSendAt < 350) return;
      const txt = String(rawText || lastDraft || '').trim();
      if (!txt) return;
      lastSendAt = now;
      lastDraft = '';
      const roam = getRoam();
      if (!roam) return;
      const m = SLASH_RE.exec(txt);
      if (m) roam.onHostEvent?.('slash-cmd', { cmd: m[1].toLowerCase() });
      else roam.onHostEvent?.('send', {});
    }

    const onInput = (ev) => {
      if (destroyed) return;
      const t = ev?.target;
      if (!t?.matches?.(ED_SEL) || !t.closest?.(COMP_SEL)) return;
      const txt = readEditorText(t);
      lastDraft = txt;
      getRoam()?.onUserType?.(txt);
    };

    const onKeyDown = (ev) => {
      if (destroyed || !ev || ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const t = ev.target;
      if (!t?.matches?.(ED_SEL) || !t.closest?.(COMP_SEL)) return;
      fireSend(readEditorText(t));
    };

    const onClick = (ev) => {
      if (destroyed) return;
      const btn = ev?.target?.closest?.(SEND_BTN_SEL);
      if (!btn) return;
      const comp = btn.closest?.(COMP_SEL);
      const ed = comp?.querySelector?.(ED_SEL);
      fireSend(ed ? readEditorText(ed) : lastDraft);
    };

    doc.addEventListener?.('input', onInput, true);
    doc.addEventListener?.('keydown', onKeyDown, true);
    doc.addEventListener?.('click', onClick, true);

    function pollHostState() {
      if (destroyed) return;
      const streaming = detectStreamingFromDom(doc, win);
      const camp = detectCampFromDom(doc);
      if (streaming !== lastStreaming || camp !== lastCamp) {
        lastStreaming = streaming;
        lastCamp = camp;
        getRoam()?.onHostState?.({ streaming, camp, hasError: false });
      }
    }

    const pollTimer = setInterval(pollHostState, 380);
    if (typeof pollTimer?.unref === 'function') pollTimer.unref();
    pollHostState();

    return {
      pollNow: pollHostState,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        clearInterval(pollTimer);
        try { doc.removeEventListener?.('input', onInput, true); } catch {}
        try { doc.removeEventListener?.('keydown', onKeyDown, true); } catch {}
        try { doc.removeEventListener?.('click', onClick, true); } catch {}
      },
    };
  }

  return { createStandaloneHostEvents, detectCampFromDom, detectStreamingFromDom, SLASH_RE };
});
