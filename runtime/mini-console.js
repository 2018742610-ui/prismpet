// PrismPet Standalone: Floating Frosted-Glass Mini Console (Shadow DOM isolated, STRICTLY 0 innerHTML!)
// Triggered by Option+Shift+P (macOS) / Alt+Shift+P (Win/Linux) OR right-clicking the right-corner pixel candle.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.__prismPetMiniConsole = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__prismPetMiniConsole = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const HOST_ID = 'prismpet-standalone-console-host';
  const SQUAD = [
    { key: 'c', kind: 'clawd', hex: '#d97757', rgb: '217,119,87', zh: ['Claude · 橙蟹', '温柔克制 · 咖啡工匠'], en: ['Claude · Crab', 'Gentle craftsman · Coffee'] },
    { key: 'k', kind: 'cat', hex: '#947fd6', rgb: '148,127,214', zh: ['Gemini · 紫猫', '好奇跳脱 · 高敏感猫猫'], en: ['Gemini · Cat', 'Curious · Sensitive kitty'] },
    { key: 'd', kind: 'dragon', hex: '#d7dfef', rgb: '215,223,239', zh: ['GPT · 白龙', '社牛金毛 · 夸夸气氛组'], en: ['GPT · Dragon', 'Social hype · Cheerleader'] },
    { key: 'w', kind: 'whale', hex: '#4e6fff', rgb: '78,111,255', zh: ['DeepSeek · 蓝鲸', '深度思考 · 反差摸鱼'], en: ['DeepSeek · Whale', 'Deep thinker · Chill napper'] },
  ];
  const HAB_OPTS = [
    ['auto', '昼夜自动', 'Auto'],
    ['candle', '小蜡烛', 'Candle'],
    ['coffee', '热咖啡', 'Coffee'],
    ['crystal', '棱镜晶', 'Crystal'],
    ['campfire', '小篝火', 'Campfire'],
    ['cactus', '仙人掌', 'Cactus'],
  ];
  const GUIDE_ZH = [
    ['单击 1 / 2-3 / 4+', '专属回应 → 腮红 → 生闷气'],
    ['长按 0.4s / 右键', '摸头哄好 / 偏爱大餐 + 围观'],
    ['猛晃 3 下 / 重摔', '头顶绕圈 3px 金星晕眩'],
    ['按压输入框 / 穿边', '圆角果冻压缩回弹 / 跨栏挤压'],
    ['拖进聊天图片', '3.6s 合影定格 · 融图与躲猫猫'],
    ['左键 / 右键小蜡烛', '一键召回集合 / 打开本面板'],
  ];
  const GUIDE_EN = [
    ['Click 1 / 2-3 / 4+', 'Reaction -> Blush -> Sulk'],
    ['Hold 0.4s / Right-click', 'Pet & forgive / Favorite feast'],
    ['Shake 3x / Hard drop', 'Orbiting 3px gold dizzy stars'],
    ['Press composer / Cross', 'Rounded jelly bounce & seam squeeze'],
    ['Drop in chat image', '3.6s photo-op, ambient tint & peek'],
    ['Left / Right candle', 'Toggle recall / Open this console'],
  ];

  const CONSOLE_CSS = [
    ':host{all:initial;position:fixed;right:20px;bottom:24px;z-index:10040;font-family:"PingFang SC","SF Pro Text","Segoe UI Variable",system-ui,sans-serif;color:#f1f5f9}',
    '.pp-card{width:348px;max-height:82vh;overflow-y:auto;border-radius:14px;background:rgba(19,20,24,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 24px 64px rgba(0,0,0,.55);backdrop-filter:blur(18px) saturate(1.12);padding:14px;display:flex;flex-direction:column;gap:10px;color:#f1f5f9}',
    ':host([data-light="1"]) .pp-card{background:rgba(255,255,255,.94);border-color:rgba(15,23,42,.13);box-shadow:0 20px 54px rgba(15,23,42,.18);color:#0f172a}',
    '.pp-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
    '.pp-title{font-size:13px;font-weight:700;letter-spacing:-.01em}',
    '.pp-sub{font-size:11px;color:#94a3b8;margin-top:1px}',
    ':host([data-light="1"]) .pp-sub{color:#64748b}',
    '.pp-btn{appearance:none;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:inherit;border-radius:8px;padding:5px 9px;font-size:11.5px;font-weight:500;cursor:pointer;transition:background 120ms,border-color 120ms}',
    ':host([data-light="1"]) .pp-btn{border-color:rgba(15,23,42,.14);background:rgba(15,23,42,.05)}',
    '.pp-btn:hover{background:rgba(255,255,255,.15)}',
    ':host([data-light="1"]) .pp-btn:hover{background:rgba(15,23,42,.10)}',
    '.pp-btn.primary{width:100%;padding:8px 12px;font-weight:600;background:rgba(96,165,250,.18);border-color:rgba(96,165,250,.48);color:#dbeafe}',
    ':host([data-light="1"]) .pp-btn.primary{background:#1e293b;border-color:transparent;color:#f8fafc}',
    '.pp-btn.active{background:rgba(245,158,11,.22);border-color:rgba(245,158,11,.85);color:#fde68a;font-weight:600}',
    ':host([data-light="1"]) .pp-btn.active{background:rgba(245,158,11,.18);border-color:#d97706;color:#92400e}',
    '.pp-sec{border:1px solid rgba(255,255,255,.09);border-radius:11px;padding:10px;background:rgba(255,255,255,.03);display:flex;flex-direction:column;gap:8px}',
    ':host([data-light="1"]) .pp-sec{border-color:rgba(15,23,42,.09);background:rgba(15,23,42,.025)}',
    '.pp-sec-t{font-size:11px;font-weight:600;color:#94a3b8;text-transform:uppercase;letter-spacing:.04em}',
    '.pp-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}',
    '.pp-pet{border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:8px;cursor:pointer;display:flex;flex-direction:column;gap:4px;transition:all 120ms}',
    '.pp-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px}',
    '.pp-seg{display:inline-flex;gap:4px;flex-wrap:wrap}',
    '.pp-in{background:rgba(0,0,0,.22);border:1px solid rgba(255,255,255,.15);color:inherit;border-radius:7px;padding:4px 7px;font-size:11px;outline:0;font-family:ui-monospace,Menlo,monospace}',
    ':host([data-light="1"]) .pp-in{background:#f1f5f9;border-color:rgba(15,23,42,.15)}',
    '.pp-guide-row{display:flex;justify-content:space-between;gap:8px;font-size:10.8px;padding:3px 0;border-bottom:1px solid rgba(148,163,184,.14)}',
    '.pp-foot{font-size:10.5px;color:#94a3b8;display:flex;justify-content:space-between;align-items:center}',
  ].join('');

  function mk(doc, tag, props, kids) {
    const el = doc.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style') Object.assign(el.style, v);
        else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
        else if (k === 'value' || k === 'hidden' || k === 'disabled' || k === 'tabIndex') el[k] = v;
        else el.setAttribute(k, String(v));
      }
    }
    if (kids) for (const k of kids) if (k) el.appendChild(k);
    return el;
  }

  function parseRoster(spec) {
    const s = String(spec || 'quad');
    if (s === 'off') return { c: 0, k: 0, d: 0, w: 0 };
    if (s === 'crab' || s === 'dual') return { c: 1, k: 1, d: 0, w: 0 };
    if (s === 'quad' || s === 'quad-minis') return { c: 1, k: 1, d: 1, w: 1 };
    return { c: /c[1-4]/.test(s) ? 1 : 0, k: /k[1-4]/.test(s) ? 1 : 0, d: /d[1-4]/.test(s) ? 1 : 0, w: /w[1-4]/.test(s) ? 1 : 0 };
  }

  function encodeRoster(r) {
    const on = [['c', r.c], ['k', r.k], ['d', r.d], ['w', r.w]].filter(([, v]) => v > 0);
    if (!on.length) return 'off';
    if (on.length === 4) return 'quad';
    if (on.length === 2 && r.c && r.k) return 'crab';
    return 'r:' + on.map(([k]) => `${k}1`).join(',');
  }

  function createStandaloneMiniConsole(opts = {}) {
    const win = opts.window || opts.win || (typeof window !== 'undefined' ? window : G);
    const doc = opts.document || opts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    if (!doc?.createElement) return null;

    let host = null;
    let shadow = null;
    let opened = false;
    let destroyed = false;

    const getCfg = () => opts.getConfig?.() || {};
    const getRoam = () => opts.getRoam?.() || null;
    const isZh = () => {
      const l = String(getCfg().language || win?.navigator?.language || 'zh-CN').toLowerCase();
      return l === 'auto' || l.startsWith('zh');
    };
    const L = (zh, en) => (isZh() ? zh : en);
    const fmtSc = (raw) => {
      const s = String(raw || 'Alt+Shift+M');
      return /mac/i.test(String(win?.navigator?.platform || win?.navigator?.userAgent || ''))
        ? s.replace(/\bAlt\b/gi, 'Option')
        : s.replace(/\bOption\b/gi, 'Alt');
    };
    const isLightTheme = () => {
      try {
        const bg = win?.getComputedStyle?.(doc.body)?.backgroundColor || '';
        const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (m) return (0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]) > 145;
      } catch {}
      return Boolean(win?.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    };

    function patch(obj) {
      opts.patchConfig?.(obj);
      if (opened) render();
    }

    function render() {
      if (!shadow || destroyed) return;
      while (shadow.firstChild) shadow.removeChild(shadow.firstChild);
      if (isLightTheme()) host.setAttribute('data-light', '1');
      else host.removeAttribute('data-light');

      const cfg = getCfg();
      const roam = getRoam();
      const st = roam?.getStatus?.() || { status: 'roaming', petCount: 4 };
      const roster = parseRoster(cfg.mascot);
      const count = roster.c + roster.k + roster.d + roster.w;
      const recalled = st.status === 'recalled';

      shadow.appendChild(mk(doc, 'style', { text: CONSOLE_CSS }));

      // Header
      const closeBtn = mk(doc, 'button', { class: 'pp-btn', text: '✕', 'aria-label': 'Close', on: { click: close } });
      const head = mk(doc, 'div', { class: 'pp-head' }, [
        mk(doc, 'div', {}, [
          mk(doc, 'div', { class: 'pp-title', text: 'PrismPet Standalone' }),
          mk(doc, 'div', {
            class: 'pp-sub',
            text: !count ? L('已休眠 · 0 只在场', 'Sleeping · 0 active') : recalled ? L(`已召回集合 · ${count} 只在场`, `Recalled · ${count} active`) : L(`全窗口漫游中 · ${count} 只在场`, `Roaming · ${count} active`),
          }),
        ]),
        closeBtn,
      ]);

      // Primary Recall button
      const recBtn = mk(doc, 'button', {
        class: 'pp-btn primary',
        'data-testid': 'pp-recall-btn',
        text: recalled
          ? L(`释放全窗口漫游（${fmtSc(cfg.mascotRoamShortcut)}）`, `Release Free Roaming (${fmtSc(cfg.mascotRoamShortcut)})`)
          : L(`一键召回输入框集合（${fmtSc(cfg.mascotRoamShortcut)}）`, `Recall Squad to Composer (${fmtSc(cfg.mascotRoamShortcut)})`),
        on: { click: () => { roam?.toggleRecall?.(); setTimeout(() => { if (opened) render(); }, 60); } },
      });

      // 4-AI Squad Grid
      const grid = mk(doc, 'div', { class: 'pp-grid' }, SQUAD.map((p) => {
        const on = roster[p.key] > 0;
        const toggle = () => { roster[p.key] = on ? 0 : 1; patch({ mascot: encodeRoster(roster) }); };
        const actRow = mk(doc, 'div', { style: { display: on ? 'flex' : 'none', gap: '4px', marginTop: '3px' } }, [
          mk(doc, 'button', { class: 'pp-btn', text: L('摸头', 'Pet'), style: { fontSize: '10px', padding: '2px 6px' }, on: { click: (e) => { e.stopPropagation(); roam?.interactPet?.(p.kind, 'pet'); } } }),
          mk(doc, 'button', { class: 'pp-btn', text: L('投喂', 'Feed'), style: { fontSize: '10px', padding: '2px 6px' }, on: { click: (e) => { e.stopPropagation(); roam?.interactPet?.(p.kind, 'feed'); } } }),
        ]);
        return mk(doc, 'div', {
          class: 'pp-pet', role: 'button', tabIndex: 0, 'data-testid': `pp-pet-${p.kind}`,
          style: { borderColor: on ? `rgba(${p.rgb},.65)` : '', background: on ? `rgba(${p.rgb},.12)` : '', opacity: on ? '1' : '0.58' },
          on: { click: toggle, keydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } } },
        }, [
          mk(doc, 'div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
            mk(doc, 'span', { style: { width: '9px', height: '9px', borderRadius: '2px', background: p.hex, display: 'inline-block' } }),
            mk(doc, 'span', { text: isZh() ? p.zh[0] : p.en[0], style: { fontSize: '11.5px', fontWeight: '600' } }),
          ]),
          mk(doc, 'span', { text: isZh() ? p.zh[1] : p.en[1], style: { fontSize: '10px', opacity: '0.78' } }),
          actRow,
        ]);
      }));

      const squadSec = mk(doc, 'div', { class: 'pp-sec' }, [
        mk(doc, 'div', { class: 'pp-row' }, [
          mk(doc, 'span', { class: 'pp-sec-t', text: L('四小只 AI 阵容', '4-AI Squad') }),
          mk(doc, 'div', { class: 'pp-seg' }, [
            mk(doc, 'button', { class: 'pp-btn', text: L('全员登场', 'All 4'), style: { fontSize: '10.5px', padding: '2px 7px' }, on: { click: () => patch({ mascot: 'quad' }) } }),
            mk(doc, 'button', { class: 'pp-btn', text: L('全部休息', 'Rest'), style: { fontSize: '10.5px', padding: '2px 7px' }, on: { click: () => patch({ mascot: 'off' }) } }),
          ]),
        ]),
        grid,
      ]);

      // Rhythm, Habitat Prop & Shortcut
      const mkSeg = (key, cur, items) => mk(doc, 'div', { class: 'pp-seg' }, items.map(([val, zh, en]) =>
        mk(doc, 'button', {
          class: `pp-btn${cur === val ? ' active' : ''}`,
          text: L(zh, en),
          style: { fontSize: '10.5px', padding: '3px 7px' },
          on: { click: () => patch({ [key]: val }) },
        })
      ));

      const scInput = mk(doc, 'input', {
        class: 'pp-in', value: String(cfg.mascotRoamShortcut || 'Alt+Shift+M'), style: { width: '112px', textAlign: 'center' },
        on: { change: () => patch({ mascotRoamShortcut: scInput.value.trim() || 'Alt+Shift+M' }) },
      });

      const roamSec = mk(doc, 'div', { class: 'pp-sec' }, [
        mk(doc, 'span', { class: 'pp-sec-t', text: L('漫游节奏与摆件', 'Rhythm & Prop') }),
        mk(doc, 'div', { class: 'pp-row' }, [
          mk(doc, 'span', { text: L('日常活跃度', 'Activity') }),
          mkSeg('mascotRoamActivity', cfg.mascotRoamActivity || 'balanced', [['calm', '安静', 'Calm'], ['balanced', '均衡', 'Balanced'], ['lively', '活泼', 'Lively']]),
        ]),
        mk(doc, 'div', { class: 'pp-row' }, [
          mk(doc, 'span', { text: L('右下角摆件', 'Habitat Prop') }),
          mkSeg('habitatProp', cfg.habitatProp || 'auto', HAB_OPTS.slice(0, 4)),
        ]),
        mk(doc, 'div', { class: 'pp-row' }, [
          mk(doc, 'span', { text: L('召回快捷键', 'Recall Key') }),
          scInput,
        ]),
      ]);

      // Semantic Brain
      const brainOut = mk(doc, 'div', { style: { fontSize: '10.5px', color: '#94a3b8' } });
      const epIn = mk(doc, 'input', { class: 'pp-in', value: String(cfg.mascotBrainEndpoint || 'http://127.0.0.1:11434'), style: { width: '100%' }, on: { change: () => patch({ mascotBrainEndpoint: epIn.value.trim() || 'http://127.0.0.1:11434' }) } });
      const mdIn = mk(doc, 'input', { class: 'pp-in', value: String(cfg.mascotBrainModel || 'qwen3:4b'), style: { width: '100%' }, on: { change: () => patch({ mascotBrainModel: mdIn.value.trim() || 'qwen3:4b' }) } });
      const llmBox = mk(doc, 'div', { hidden: (cfg.mascotBrain || 'auto') !== 'auto', style: { display: (cfg.mascotBrain || 'auto') === 'auto' ? 'flex' : 'none', flexDirection: 'column', gap: '6px' } }, [
        mk(doc, 'div', { class: 'pp-grid' }, [epIn, mdIn]),
        mk(doc, 'div', { class: 'pp-seg' }, [
          mk(doc, 'button', {
            class: 'pp-btn', text: L('探测本机模型', 'Probe'), style: { fontSize: '10.5px' },
            on: { click: async () => { brainOut.textContent = L('探测中…', 'Probing...'); const r = await roam?.probeModels?.(); brainOut.textContent = r?.ok && r.models?.length ? r.models.slice(0, 4).join(', ') : L('未检测到本机模型（本地规则已生效）', 'No local model (Tier 1 active)'); } },
          }),
          mk(doc, 'button', {
            class: 'pp-btn', text: L('测试连接', 'Test'), style: { fontSize: '10.5px' },
            on: { click: async () => { brainOut.textContent = L('测试中…', 'Testing...'); const r = await roam?.testBrainConnection?.(); brainOut.textContent = r?.ok ? `OK · ${r.model} (${r.latencyMs}ms)` : `Offline · ${r?.error || 'Tier 1 active'}`; } },
          }),
        ]),
        brainOut,
      ]);
      const brainSec = mk(doc, 'div', { class: 'pp-sec' }, [
        mk(doc, 'div', { class: 'pp-row' }, [
          mk(doc, 'span', { class: 'pp-sec-t', text: L('语义情绪大脑', 'Mood Brain') }),
          mkSeg('mascotBrain', cfg.mascotBrain || 'auto', [['auto', '双层自动', 'Auto'], ['local', '本地规则', 'Local'], ['off', '关闭', 'Off']]),
        ]),
        llmBox,
      ]);

      // Collapsible Guide
      const guideBody = mk(doc, 'div', { hidden: true, style: { display: 'none', marginTop: '4px' } }, (isZh() ? GUIDE_ZH : GUIDE_EN).map(([k, v]) =>
        mk(doc, 'div', { class: 'pp-guide-row' }, [mk(doc, 'strong', { text: k }), mk(doc, 'span', { text: v, style: { opacity: '0.82' } })])
      ));
      const guideToggle = mk(doc, 'button', {
        class: 'pp-btn', text: L('展开互动手势速查 ▾', 'Show Gesture Guide ▾'), style: { width: '100%', textAlign: 'left' },
        on: { click: () => { const open = guideBody.hidden; guideBody.hidden = !open; guideBody.style.display = open ? 'block' : 'none'; guideToggle.textContent = open ? L('收起互动手势速查 ▴', 'Hide Gesture Guide ▴') : L('展开互动手势速查 ▾', 'Show Gesture Guide ▾'); } },
      });

      const foot = mk(doc, 'div', { class: 'pp-foot' }, [
        mk(doc, 'span', { text: L(`快捷键 ${fmtSc(cfg.consoleShortcut || 'Alt+Shift+P')} 开关`, `${fmtSc(cfg.consoleShortcut || 'Alt+Shift+P')} toggle`) }),
        mk(doc, 'span', { text: 'GPL-3.0 · Standalone' }),
      ]);

      shadow.appendChild(mk(doc, 'div', { class: 'pp-card', 'data-testid': 'pp-mini-console' }, [head, recBtn, squadSec, roamSec, brainSec, guideToggle, guideBody, foot]));
    }

    function open() {
      if (destroyed) return;
      if (!host) {
        host = doc.createElement('div');
        host.id = HOST_ID;
        host.setAttribute('data-prismpet-standalone-owned', '1');
        host.setAttribute('data-ag-no-i18n', '');
        shadow = typeof host.attachShadow === 'function' ? host.attachShadow({ mode: 'open' }) : host;
        (doc.body || doc.documentElement)?.appendChild?.(host);
      }
      host.hidden = false;
      host.style.display = 'block';
      opened = true;
      render();
    }

    function close() {
      opened = false;
      if (host) { host.hidden = true; host.style.display = 'none'; }
    }

    function toggle() { if (opened) close(); else open(); }

    const onKey = (ev) => {
      if (destroyed) return;
      if (opened && ev.key === 'Escape') { close(); return; }
      const stM = win?.__agPrismMascotRoamStyles || globalThis.__agPrismMascotRoamStyles;
      const spec = getCfg().consoleShortcut || 'Alt+Shift+P';
      if (stM?.matchShortcut?.(ev, spec)) {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        toggle();
      }
    };
    const onOutside = (ev) => {
      if (!opened || !host) return;
      const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [ev.target];
      if (!path.includes(host) && !ev.target?.closest?.('.ag-v2-habitat-prop')) close();
    };
    win?.addEventListener?.('keydown', onKey, true);
    doc.addEventListener?.('pointerdown', onOutside, true);

    return {
      open,
      close,
      toggle,
      isOpen: () => opened,
      refresh: () => { if (opened) render(); },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        opened = false;
        try { win?.removeEventListener?.('keydown', onKey, true); } catch {}
        try { doc.removeEventListener?.('pointerdown', onOutside, true); } catch {}
        try { host?.remove?.(); } catch {}
        host = shadow = null;
      },
    };
  }

  return { createStandaloneMiniConsole, HOST_ID, parseRoster, encodeRoster };
});
