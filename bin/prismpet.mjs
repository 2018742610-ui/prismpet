#!/usr/bin/env node
// PrismPet Standalone CLI: install | uninstall | start | stop | status
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG, getConfigDir, getConfigPath, readConfig, writeConfigAtomic } from '../src/config.mjs';
import { discoverAntigravityCdp, CdpSession } from '../src/cdp-client.mjs';
import { isProcessAlive, readPidFile } from '../src/daemon.mjs';
import { TEARDOWN_EXPRESSION } from '../src/bundle.mjs';
import {
  detectObsidianPrismInstalled,
  getInstallAppDir,
  installPlatformLauncher,
  removePlatformLauncher,
  spawnDetachedDaemon,
  stopRunningDaemon,
} from '../src/platform.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_ROOT = path.resolve(HERE, '..');

function copyTree(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, ent.name);
    const d = path.join(dstDir, ent.name);
    if (ent.isDirectory()) count += copyTree(s, d);
    else { fs.copyFileSync(s, d); count++; }
  }
  return count;
}

async function teardownLiveWindows() {
  let cleaned = 0;
  try {
    const disc = await discoverAntigravityCdp();
    for (const t of (disc?.targets || [])) {
      try {
        const s = await CdpSession.connect(t.webSocketDebuggerUrl, 2000);
        await s.send('Runtime.evaluate', { expression: TEARDOWN_EXPRESSION, returnByValue: true }, 2000);
        s.close();
        cleaned++;
      } catch {}
    }
  } catch {}
  return cleaned;
}

async function runInstall(flags) {
  const cfgDir = getConfigDir(flags.configDir);
  const appDir = getInstallAppDir(cfgDir);
  const prismState = detectObsidianPrismInstalled();

  // Stop existing standalone daemon first
  const prevStop = stopRunningDaemon(cfgDir);

  // Copy standalone runtime + src + bin + metadata
  fs.rmSync(appDir, { recursive: true, force: true });
  let copied = 0;
  for (const sub of ['runtime', 'src', 'bin', 'assets']) {
    const srcSub = path.join(SOURCE_ROOT, sub);
    if (fs.existsSync(srcSub)) copied += copyTree(srcSub, path.join(appDir, sub));
  }
  for (const f of ['package.json', 'LICENSE', 'NOTICE', 'config.example.json']) {
    const sf = path.join(SOURCE_ROOT, f);
    if (fs.existsSync(sf)) { fs.copyFileSync(sf, path.join(appDir, f)); copied++; }
  }

  // Preserve existing config.json or initialize cleanly
  const cfgPath = getConfigPath(cfgDir);
  const preservedConfig = fs.existsSync(cfgPath);
  if (!preservedConfig) writeConfigAtomic(DEFAULT_CONFIG, cfgDir);

  const daemonScript = path.join(appDir, 'src', 'daemon.mjs');
  const launcher = flags.noLauncher ? { ok: true, skipped: true } : installPlatformLauncher({ daemonScript, iconPath: path.join(appDir, 'assets', 'logo.svg') });
  const daemon = flags.noStart ? { started: false, skipped: true } : spawnDetachedDaemon(daemonScript, cfgDir);

  const out = {
    ok: true,
    action: 'install',
    configDir: cfgDir,
    appDir,
    copiedFiles: copied,
    preservedConfig,
    stoppedPrevious: prevStop,
    launcher,
    daemon,
    coexistenceNote: prismState.installed
      ? 'Obsidian Prism detected on this machine; PrismPet Standalone automatically yields whenever Obsidian Prism Ch30 is active to prevent duplicate pets.'
      : null,
  };
  console.log(JSON.stringify(out, null, 2));
}

async function runUninstall(flags) {
  const cfgDir = getConfigDir(flags.configDir);
  const appDir = getInstallAppDir(cfgDir);
  const stopped = stopRunningDaemon(cfgDir);
  const cleanedWindows = flags.noTeardown ? 0 : await teardownLiveWindows();
  const launcher = removePlatformLauncher();
  if (fs.existsSync(appDir)) fs.rmSync(appDir, { recursive: true, force: true });
  if (flags.purge && fs.existsSync(cfgDir)) fs.rmSync(cfgDir, { recursive: true, force: true });
  console.log(JSON.stringify({ ok: true, action: 'uninstall', configDir: cfgDir, stopped, cleanedWindows, launcher, purged: Boolean(flags.purge) }, null, 2));
}

async function runStart(flags) {
  const cfgDir = getConfigDir(flags.configDir);
  const appDaemon = path.join(getInstallAppDir(cfgDir), 'src', 'daemon.mjs');
  const script = fs.existsSync(appDaemon) ? appDaemon : path.join(SOURCE_ROOT, 'src', 'daemon.mjs');
  const existing = readPidFile(cfgDir);
  if (existing && isProcessAlive(existing)) {
    console.log(JSON.stringify({ ok: true, action: 'start', alreadyRunning: true, pid: existing }, null, 2));
    return;
  }
  const started = spawnDetachedDaemon(script, cfgDir);
  console.log(JSON.stringify({ ok: true, action: 'start', ...started, script }, null, 2));
}

async function runStop(flags) {
  const cfgDir = getConfigDir(flags.configDir);
  const stopped = stopRunningDaemon(cfgDir);
  const cleanedWindows = flags.teardown ? await teardownLiveWindows() : 0;
  console.log(JSON.stringify({ ok: true, action: 'stop', ...stopped, cleanedWindows }, null, 2));
}

async function runStatus(flags) {
  const cfgDir = getConfigDir(flags.configDir);
  const pid = readPidFile(cfgDir);
  const daemonAlive = Boolean(pid && isProcessAlive(pid));
  const cdp = await discoverAntigravityCdp();
  const prism = detectObsidianPrismInstalled();
  console.log(JSON.stringify({
    ok: true,
    configDir: cfgDir,
    installed: fs.existsSync(getInstallAppDir(cfgDir)),
    daemon: { alive: daemonAlive, pid: daemonAlive ? pid : 0 },
    config: readConfig(cfgDir),
    antigravityCdp: cdp ? { port: cdp.port, eligibleWindows: cdp.targets.length } : null,
    obsidianPrismCoexistence: prism,
  }, null, 2));
}

const args = process.argv.slice(2);
const cmd = (args.find((a) => !a.startsWith('-')) || 'status').toLowerCase();
const flags = {
  purge: args.includes('--purge'),
  teardown: args.includes('--teardown'),
  noTeardown: args.includes('--no-teardown'),
  noStart: args.includes('--no-start'),
  noLauncher: args.includes('--no-launcher'),
  configDir: (args.find((a) => a.startsWith('--config-dir=')) || '').slice('--config-dir='.length),
};

const handlers = { install: runInstall, uninstall: runUninstall, start: runStart, stop: runStop, status: runStatus };
if (!handlers[cmd]) {
  console.error('Usage: prismpet <install|uninstall|start|stop|status> [--purge] [--no-start] [--no-launcher] [--config-dir=PATH]');
  process.exit(1);
}
handlers[cmd](flags).catch((err) => {
  console.error(JSON.stringify({ ok: false, error: String(err?.message || err) }));
  process.exit(1);
});
