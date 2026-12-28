// PrismPet Standalone: Cross-Platform Lossless Launcher & Detached Daemon Helpers (macOS / Windows / Linux)
// Zero app.asar patching, zero PowerShell/VBS AV heuristics, zero sudo!
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { getConfigDir } from './config.mjs';
import { isProcessAlive, readPidFile, removePidFile } from './daemon.mjs';

export const IS_MAC = process.platform === 'darwin';
export const IS_WIN = process.platform === 'win32';
export const IS_LINUX = process.platform === 'linux';

export function getInstallAppDir(configDir = '') {
  return path.join(getConfigDir(configDir), 'app');
}

export function getMacLauncherPath(homeDir = os.homedir()) {
  return path.join(homeDir, 'Applications', 'Antigravity PrismPet.app');
}

export function getWinLauncherPath(homeDir = os.homedir()) {
  return path.join(homeDir, 'Desktop', 'Antigravity PrismPet.cmd');
}

export function getLinuxDesktopPath(homeDir = os.homedir(), env = process.env) {
  const xdg = env.XDG_DATA_HOME ? path.resolve(env.XDG_DATA_HOME) : path.join(homeDir, '.local', 'share');
  return path.join(xdg, 'applications', 'antigravity-prismpet.desktop');
}

export function createMacLosslessLauncher({ homeDir = os.homedir(), targetApp = '/Applications/Antigravity.app', daemonScript = '' } = {}) {
  const appDir = getMacLauncherPath(homeDir);
  const contents = path.join(appDir, 'Contents');
  const macosDir = path.join(contents, 'MacOS');
  const resDir = path.join(contents, 'Resources');
  fs.mkdirSync(macosDir, { recursive: true });
  fs.mkdirSync(resDir, { recursive: true });

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Antigravity PrismPet</string>
  <key>CFBundleDisplayName</key><string>Antigravity PrismPet</string>
  <key>CFBundleIdentifier</key><string>io.github.prismpet.standalone.launcher</string>
  <key>CFBundleVersion</key><string>1.0.0</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>LSUIElement</key><true/>
</dict>
</plist>
`;
  fs.writeFileSync(path.join(contents, 'Info.plist'), plist, 'utf8');

  const nodeBin = process.execPath;
  const startDaemonLine = daemonScript
    ? `"${nodeBin}" "${daemonScript}" >/dev/null 2>&1 &\n`
    : '';
  const launchScript = `#!/bin/sh
# PrismPet Standalone lossless launcher (does NOT modify Antigravity.app or app.asar)
${startDaemonLine}open -a "${targetApp}" --args --remote-debugging-port=0
`;
  const launchPath = path.join(macosDir, 'launch');
  fs.writeFileSync(launchPath, launchScript, { encoding: 'utf8', mode: 0o755 });
  fs.writeFileSync(path.join(resDir, '.prismpet-standalone-launcher'), '1\n', 'utf8');
  return { ok: true, platform: 'darwin', launcherPath: appDir, targetApp };
}

export function createWinLosslessLauncher({ homeDir = os.homedir(), env = process.env, daemonScript = '' } = {}) {
  const localApp = env.LOCALAPPDATA || path.join(homeDir, 'AppData', 'Local');
  const progFiles = env.ProgramFiles || 'C:\\Program Files';
  const candidates = [
    path.join(localApp, 'Programs', 'antigravity', 'Antigravity.exe'),
    path.join(localApp, 'antigravity', 'Antigravity.exe'),
    path.join(progFiles, 'Antigravity', 'Antigravity.exe'),
  ];
  const exePath = candidates.find((p) => fs.existsSync(p)) || candidates[0];
  const cmdPath = getWinLauncherPath(homeDir);
  fs.mkdirSync(path.dirname(cmdPath), { recursive: true });
  const daemonLine = daemonScript ? `start "" /B "${process.execPath}" "${daemonScript}"\r\n` : '';
  const script = `@echo off\r\nrem PrismPet Standalone lossless launcher (zero app.asar patch)\r\n${daemonLine}start "" "${exePath}" --remote-debugging-port=0\r\n`;
  fs.writeFileSync(cmdPath, script, 'utf8');
  return { ok: true, platform: 'win32', launcherPath: cmdPath, targetExe: exePath };
}

export function createLinuxLosslessLauncher({ homeDir = os.homedir(), env = process.env, targetBin = 'antigravity', iconPath = '' } = {}) {
  const desktopPath = getLinuxDesktopPath(homeDir, env);
  fs.mkdirSync(path.dirname(desktopPath), { recursive: true });
  // Refuse symlink overwrite for security
  try {
    if (fs.lstatSync(desktopPath).isSymbolicLink()) throw new Error('refuse_symlink_desktop');
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  const content = [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Antigravity PrismPet',
    'Comment=Launch Google Antigravity with PrismPet Standalone desktop pets',
    `Exec=${targetBin} --remote-debugging-port=0 %U`,
    ...(iconPath ? [`Icon=${iconPath}`] : []),
    'Terminal=false',
    'Categories=Development;Utility;',
    '# prismpet-standalone-launcher=1',
    '',
  ].join('\n');
  fs.writeFileSync(desktopPath, content, { encoding: 'utf8', mode: 0o644 });
  return { ok: true, platform: 'linux', launcherPath: desktopPath, targetBin };
}

export function installPlatformLauncher(opts = {}) {
  if (IS_MAC) return createMacLosslessLauncher(opts);
  if (IS_WIN) return createWinLosslessLauncher(opts);
  if (IS_LINUX) return createLinuxLosslessLauncher(opts);
  return { ok: false, platform: process.platform, reason: 'unsupported_platform' };
}

export function removePlatformLauncher({ homeDir = os.homedir(), env = process.env } = {}) {
  try {
    if (IS_MAC) {
      const p = getMacLauncherPath(homeDir);
      if (fs.existsSync(path.join(p, 'Contents', 'Resources', '.prismpet-standalone-launcher'))) {
        fs.rmSync(p, { recursive: true, force: true });
        return { removed: true, path: p };
      }
    } else if (IS_WIN) {
      const p = getWinLauncherPath(homeDir);
      if (fs.existsSync(p)) { fs.unlinkSync(p); return { removed: true, path: p }; }
    } else if (IS_LINUX) {
      const p = getLinuxDesktopPath(homeDir, env);
      if (fs.existsSync(p) && fs.readFileSync(p, 'utf8').includes('# prismpet-standalone-launcher=1')) {
        fs.unlinkSync(p);
        return { removed: true, path: p };
      }
    }
  } catch {}
  return { removed: false };
}

export function spawnDetachedDaemon(daemonScript, configDir = '') {
  const env = { ...process.env, PRISMPET_CONFIG_DIR: getConfigDir(configDir) };
  const child = spawn(process.execPath, [daemonScript], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
    env,
  });
  child.unref();
  return { started: true, pid: child.pid };
}

export function stopRunningDaemon(configDir = '') {
  const pid = readPidFile(configDir);
  if (!pid) return { stopped: false, reason: 'not_running' };
  if (!isProcessAlive(pid)) {
    removePidFile(configDir, pid);
    return { stopped: false, reason: 'stale_pid_cleaned', stalePid: pid };
  }
  try {
    process.kill(pid, 'SIGTERM');
  } catch {}
  removePidFile(configDir, pid);
  return { stopped: true, pid };
}

export function detectObsidianPrismInstalled(homeDir = os.homedir()) {
  const dir = path.join(homeDir, '.gemini', 'config', 'plugins', 'obsidian-prism');
  const pidFile = path.join(dir, 'daemon.pid');
  let daemonAlive = false;
  try {
    const pid = parseInt(fs.readFileSync(pidFile, 'utf8').trim(), 10);
    daemonAlive = isProcessAlive(pid);
  } catch {}
  return { installed: fs.existsSync(dir), daemonAlive, dir };
}
