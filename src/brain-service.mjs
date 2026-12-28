// PrismPet Standalone: Tier 2 Pluggable Semantic Mood Brain (Ollama native + OpenAI-compat, 0 deps)
import { performance } from 'node:perf_hooks';

const DEFAULT_OLLAMA_ENDPOINT = 'http://127.0.0.1:11434';
const DEFAULT_MODEL = 'qwen3:4b';
const DEFAULT_TIMEOUT_MS = 7500;

export const VALID_MOODS = Object.freeze(['frustrated', 'excited', 'curious', 'focused', 'tired', 'relieved', 'neutral']);
export const VALID_SCENES = Object.freeze(['inspect_bug', 'comfort', 'celebrate', 'read_together', 'startled', 'chill']);
export const VALID_MOVES = Object.freeze(['hop_to_line', 'nuzzle_line', 'inspect_code', 'patrol_line', 'climb_away', 'gather_line', 'back_off']);
export const VALID_POSES = Object.freeze([
  'idle', 'happy', 'wow', 'worry', 'sulk', 'angry', 'tilt', 'cheerSticks',
  'readAlong', 'write', 'slashPlan', 'slashLearnBook', 'slashLearnBulb',
  'nightSip', 'dragonFlame', 'whaleSpout', 'sleep', 'yawn', 'chatGreet',
  'salute', 'spinHop', 'wave', 'pet', 'loaf', 'groom',
  'chaseDot', 'catStretch', 'peek', 'polish', 'eatFish', 'letter', 'eat', 'feedCoffee', 'feedDonut',
]);
export const VALID_SYMS = Object.freeze(['heart', 'spark', 'bang', 'q', 'sweat', 'vein', 'note', 'tilde', 'z1', 'fireSpark0']);

const MOOD_SET = new Set(VALID_MOODS);
const SCENE_SET = new Set(VALID_SCENES);
const MOVE_SET = new Set(VALID_MOVES);
const POSE_SET = new Set(VALID_POSES);
const SYM_SET = new Set(VALID_SYMS);

export const BEHAVIOR_JSON_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    mood: { type: 'string', enum: VALID_MOODS },
    scene: { type: 'string', enum: VALID_SCENES },
    intensity: { type: 'number' },
    targetLineIndex: { type: 'integer' },
    actors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pet: { type: 'string', enum: ['clawd', 'cat', 'dragon', 'whale'] },
          move: { type: 'string', enum: VALID_MOVES },
          pose: { type: 'string', enum: VALID_POSES },
          sym: { type: 'string', enum: VALID_SYMS },
        },
        required: ['pet', 'move', 'pose', 'sym'],
      },
    },
  },
  required: ['mood', 'scene', 'intensity', 'targetLineIndex', 'actors'],
});

const SYSTEM_PROMPT = [
  'You direct tiny pixel desktop pets roaming on chat text lines.',
  'Understand user emotion and intent from recent turns and visible lines [0..N].',
  'Return STRICT JSON only (no text speech bubbles, pure body language & symbols).',
  'Personalities: cat=empathy/curiosity, clawd=code/debug, dragon=hype/celebration, whale=chill/deep-think.',
].join(' ');

const SECRET_RE = /\b(?:sk-[a-zA-Z0-9_-]{16,}|gh[pousr]_[a-zA-Z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|Bearer\s+[a-zA-Z0-9._-]{12,})\b/g;
const KV_SECRET_RE = /\b(api[_-]?key|secret|token|password)\s*[:=]\s*["']?([^\s"']{6,})["']?/gi;

export function redactTextSnippet(raw, maxLen = 320) {
  const cleaned = String(raw || '')
    .replace(SECRET_RE, '[REDACTED]')
    .replace(KV_SECRET_RE, '$1=[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 3)}...` : cleaned;
}

export function isLoopbackHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  return h === 'localhost' || h === '127.0.0.1' || h === '::1';
}

export function validateEndpointUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, reason: 'invalid_protocol' };
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    // Block cloud metadata & link-local SSRF targets
    if (host === '169.254.169.254' || host.startsWith('169.254.') || host === 'metadata.google.internal') {
      return { ok: false, reason: 'blocked_metadata_host' };
    }
    if (u.protocol === 'http:' && !isLoopbackHost(host)) {
      return { ok: false, reason: 'http_only_allowed_on_loopback' };
    }
    return { ok: true, url: u };
  } catch {
    return { ok: false, reason: 'invalid_url' };
  }
}

export function detectProtocol(endpoint) {
  const raw = String(endpoint || DEFAULT_OLLAMA_ENDPOINT).trim().replace(/\/+$/, '');
  try {
    const u = new URL(raw);
    if (/\/v1(?:\/|$)/i.test(u.pathname)) return { protocol: 'openai-compat', baseUrl: raw };
    if (isLoopbackHost(u.hostname) && (u.port === '11434' || !u.pathname || u.pathname === '/')) {
      return { protocol: 'ollama', baseUrl: raw };
    }
    return { protocol: 'openai-compat', baseUrl: raw };
  } catch {
    return { protocol: 'ollama', baseUrl: DEFAULT_OLLAMA_ENDPOINT };
  }
}

export function extractJsonFromLlmText(rawText) {
  const s = String(rawText || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!s) return null;
  try { return JSON.parse(s); } catch {}
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try { return JSON.parse(s.slice(a, b + 1)); } catch {}
  }
  return null;
}

export function normalizeLlmPlan(raw, petKinds = ['clawd', 'cat'], lineCount = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const mood = MOOD_SET.has(raw.mood) ? raw.mood : 'neutral';
  const scene = SCENE_SET.has(raw.scene) ? raw.scene : 'read_together';
  const ri = Number(raw.intensity);
  const intensity = Number.isFinite(ri) ? Math.max(0.1, Math.min(1, ri)) : 0.6;
  const maxIdx = Math.max(-1, lineCount - 1);
  const rx = Number(raw.targetLineIndex);
  const targetLineIndex = Number.isInteger(rx) && rx >= 0 && rx <= maxIdx ? rx : maxIdx;
  const allowed = new Set((Array.isArray(petKinds) && petKinds.length ? petKinds : ['clawd', 'cat']).map((p) => (p === 'crab' ? 'clawd' : p)));
  const seen = new Set();
  const actors = [];
  for (const item of (Array.isArray(raw.actors) ? raw.actors : [])) {
    if (!item || typeof item !== 'object' || actors.length >= 3) continue;
    const pet = item.pet === 'crab' ? 'clawd' : String(item.pet || '').toLowerCase();
    if (!allowed.has(pet) || seen.has(pet)) continue;
    seen.add(pet);
    actors.push({
      pet,
      move: MOVE_SET.has(item.move) ? item.move : 'hop_to_line',
      pose: POSE_SET.has(item.pose) ? item.pose : 'readAlong',
      sym: SYM_SET.has(item.sym) ? item.sym : 'note',
    });
  }
  if (!actors.length && allowed.size) {
    actors.push({ pet: Array.from(allowed)[0], move: 'hop_to_line', pose: 'readAlong', sym: 'note' });
  }
  return { mood, scene, intensity, targetLineIndex, actors };
}

export function createStandaloneBrainService(opts = {}) {
  const fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : globalThis.fetch;
  let activeAnalyzeCtrl = null;
  let activeProbeCtrl = null;

  async function probeModels({ endpoint = DEFAULT_OLLAMA_ENDPOINT, timeoutMs = 4000 } = {}) {
    const { protocol, baseUrl } = detectProtocol(endpoint);
    const targetUrl = protocol === 'ollama' ? `${baseUrl}/api/tags` : `${baseUrl.replace(/\/v1$/, '')}/v1/models`;
    const check = validateEndpointUrl(targetUrl);
    if (!check.ok) return { ok: false, models: [], error: check.reason };
    try { activeProbeCtrl?.abort?.(); } catch {}
    const ctrl = new AbortController();
    activeProbeCtrl = ctrl;
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(targetUrl, { method: 'GET', redirect: 'error', signal: ctrl.signal });
      if (!res.ok) return { ok: false, models: [], error: `http_${res.status}` };
      const data = await res.json();
      const models = protocol === 'ollama'
        ? (Array.isArray(data?.models) ? data.models.map((m) => String(m?.name || m?.model || '').trim()).filter(Boolean) : [])
        : (Array.isArray(data?.data) ? data.data.map((m) => String(m?.id || '').trim()).filter(Boolean) : []);
      return { ok: true, protocol, models };
    } catch (err) {
      return { ok: false, models: [], error: String(err?.name === 'AbortError' ? 'timeout' : (err?.message || err)) };
    } finally {
      clearTimeout(timer);
      if (activeProbeCtrl === ctrl) activeProbeCtrl = null;
    }
  }

  async function analyze({ trigger = 'chat', turns = [], lines = [], petKinds = ['clawd', 'cat'], endpoint = DEFAULT_OLLAMA_ENDPOINT, model = DEFAULT_MODEL, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const { protocol, baseUrl } = detectProtocol(endpoint);
    const targetUrl = protocol === 'ollama' ? `${baseUrl}/api/chat` : `${baseUrl.replace(/\/v1$/, '')}/v1/chat/completions`;
    const check = validateEndpointUrl(targetUrl);
    if (!check.ok) return { ok: false, error: check.reason };

    const safeTurns = (Array.isArray(turns) ? turns : []).slice(-4).map((t) => `${t.role === 'user' ? 'U' : 'A'}: ${redactTextSnippet(t.text, 280)}`);
    const safeLines = (Array.isArray(lines) ? lines : []).slice(-16).map((l) => `[${Number(l.i) | 0}] (${l.role || 'assistant'}/${l.kind || 'textLine'}) ${redactTextSnippet(l.text, 84)}`);
    const userPrompt = [`Trigger: ${trigger}`, `Available pets: ${petKinds.join(', ')}`, 'Recent turns:', ...(safeTurns.length ? safeTurns : ['(none)']), 'Visible lines:', ...(safeLines.length ? safeLines : ['(none)']), 'Output JSON matching schema.'].join('\n');

    try { activeAnalyzeCtrl?.abort?.(); } catch {}
    const ctrl = new AbortController();
    activeAnalyzeCtrl = ctrl;
    const t0 = performance.now();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const body = protocol === 'ollama'
        ? { model: model || DEFAULT_MODEL, stream: false, think: false, format: BEHAVIOR_JSON_SCHEMA, options: { temperature: 0.25, num_predict: 220 }, messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userPrompt }] }
        : { model: model || DEFAULT_MODEL, stream: false, temperature: 0.25, max_tokens: 220, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userPrompt }] };
      const res = await fetchImpl(targetUrl, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) return { ok: false, error: `http_${res.status}` };
      const data = await res.json();
      const rawContent = protocol === 'ollama' ? data?.message?.content : data?.choices?.[0]?.message?.content;
      const parsed = extractJsonFromLlmText(rawContent);
      const plan = normalizeLlmPlan(parsed, petKinds, Array.isArray(lines) ? lines.length : 0);
      if (!plan) return { ok: false, error: 'invalid_json_plan' };
      return { ok: true, provider: protocol, model: model || DEFAULT_MODEL, latencyMs: Math.round(performance.now() - t0), plan };
    } catch (err) {
      return { ok: false, error: String(err?.name === 'AbortError' ? 'timeout' : (err?.message || err)) };
    } finally {
      clearTimeout(timer);
      if (activeAnalyzeCtrl === ctrl) activeAnalyzeCtrl = null;
    }
  }

  async function testConnection({ endpoint = DEFAULT_OLLAMA_ENDPOINT, model = DEFAULT_MODEL } = {}) {
    return analyze({
      trigger: 'test-connection',
      turns: [{ role: 'user', text: 'All tests passed, awesome!' }],
      lines: [{ i: 0, role: 'user', kind: 'textLine', text: 'All tests passed, awesome!' }],
      petKinds: ['clawd', 'cat', 'dragon', 'whale'],
      endpoint,
      model,
      timeoutMs: 8500,
    });
  }

  function dispose() {
    try { activeAnalyzeCtrl?.abort?.(); } catch {}
    try { activeProbeCtrl?.abort?.(); } catch {}
    activeAnalyzeCtrl = activeProbeCtrl = null;
  }

  return { probeModels, analyze, testConnection, dispose };
}
