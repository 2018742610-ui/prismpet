// PrismPet Standalone: Atomic Config Store (100% isolated from obsidian-prism)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_CONFIG = Object.freeze({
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
  ignoreReducedMotion: false,
  language: 'auto',
});

const VALID_ACTIVITIES = new Set(['calm', 'balanced', 'lively']);
const VALID_BRAINS = new Set(['auto', 'local', 'off']);
const VALID_HABITATS = new Set(['auto', 'lamp', 'lantern', 'candle', 'campfire', 'crystal', 'starjar', 'cactus', 'hourglass', 'coffee', 'books', 'vinyl']);
const VALID_MOTIONS = new Set(['ultra', 'balanced', 'subtle', 'off']);
const ROSTER_RE = /^(?:off|crab|dual|minis|quad|quad-minis|r:(?:[ckdw][0-4](?:,[ckdw][0-4])*)?(?:\+m)?)$/;

export function getConfigDir(overrideDir = '') {
  const raw = String(overrideDir || process.env.PRISMPET_CONFIG_DIR || '').trim();
  if (raw) return path.resolve(raw);
  return path.join(os.homedir(), '.gemini', 'config', 'prismpet-standalone');
}

export function getConfigPath(overrideDir = '') {
  return path.join(getConfigDir(overrideDir), 'config.json');
}

export function sanitizeConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const mascotStr = String(src.mascot ?? DEFAULT_CONFIG.mascot).trim();
  const act = String(src.mascotRoamActivity ?? DEFAULT_CONFIG.mascotRoamActivity).trim();
  const brain = String(src.mascotBrain ?? DEFAULT_CONFIG.mascotBrain).trim();
  const hab = String(src.habitatProp ?? DEFAULT_CONFIG.habitatProp).trim();
  const motion = String(src.motionLevel ?? DEFAULT_CONFIG.motionLevel).trim();
  const endpoint = String(src.mascotBrainEndpoint ?? DEFAULT_CONFIG.mascotBrainEndpoint).trim().slice(0, 240);
  const model = String(src.mascotBrainModel ?? DEFAULT_CONFIG.mascotBrainModel).trim().slice(0, 120);
  const roamSc = String(src.mascotRoamShortcut ?? DEFAULT_CONFIG.mascotRoamShortcut).trim().slice(0, 40);
  const conSc = String(src.consoleShortcut ?? DEFAULT_CONFIG.consoleShortcut).trim().slice(0, 40);
  const lang = String(src.language ?? DEFAULT_CONFIG.language).trim().slice(0, 24);

  return {
    enabled: src.enabled !== false,
    mascot: ROSTER_RE.test(mascotStr) ? mascotStr : DEFAULT_CONFIG.mascot,
    mascotRoam: src.mascotRoam === 'off' || src.mascotRoam === false ? 'off' : 'on',
    mascotRoamActivity: VALID_ACTIVITIES.has(act) ? act : DEFAULT_CONFIG.mascotRoamActivity,
    mascotBrain: VALID_BRAINS.has(brain) ? brain : DEFAULT_CONFIG.mascotBrain,
    mascotBrainEndpoint: endpoint || DEFAULT_CONFIG.mascotBrainEndpoint,
    mascotBrainModel: model || DEFAULT_CONFIG.mascotBrainModel,
    mascotRoamShortcut: roamSc || DEFAULT_CONFIG.mascotRoamShortcut,
    consoleShortcut: conSc || DEFAULT_CONFIG.consoleShortcut,
    habitatProp: VALID_HABITATS.has(hab) ? hab : DEFAULT_CONFIG.habitatProp,
    motionLevel: VALID_MOTIONS.has(motion) ? motion : DEFAULT_CONFIG.motionLevel,
    ignoreReducedMotion: Boolean(src.ignoreReducedMotion),
    language: lang || DEFAULT_CONFIG.language,
  };
}

export function readConfig(configDir = '') {
  const p = getConfigPath(configDir);
  try {
    if (!fs.existsSync(p)) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
    return sanitizeConfig(parsed);
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function writeConfigAtomic(cfg, configDir = '') {
  const dir = getConfigDir(configDir);
  const p = path.join(dir, 'config.json');
  const clean = sanitizeConfig(cfg);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${p}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(clean, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, p);
  return clean;
}

export function patchConfig(patch, configDir = '') {
  const cur = readConfig(configDir);
  const next = sanitizeConfig({ ...cur, ...(patch && typeof patch === 'object' ? patch : {}) });
  return writeConfigAtomic(next, configDir);
}
