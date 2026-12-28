// PrismPet Standalone: 3-Platform Release Packager (Universal .zip + Linux .tar.gz + SHA256SUMS.txt)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VER = PKG.version || '1.0.0';
const DIST = path.join(ROOT, 'dist');
const STAGE_NAME = `prismpet-standalone-v${VER}`;
const STAGE = path.join(DIST, STAGE_NAME);

const INCLUDE_DIRS = ['runtime', 'src', 'bin', 'assets', 'test', 'scripts'];
const INCLUDE_FILES = ['package.json', 'LICENSE', 'NOTICE', 'README.md', 'config.example.json'];

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });

for (const dir of INCLUDE_DIRS) {
  const s = path.join(ROOT, dir);
  if (fs.existsSync(s)) copyDir(s, path.join(STAGE, dir));
}
for (const file of INCLUDE_FILES) {
  const s = path.join(ROOT, file);
  if (fs.existsSync(s)) fs.copyFileSync(s, path.join(STAGE, file));
}

const zipName = `PrismPet-Standalone-v${VER}.zip`;
const tgzName = `PrismPet-Standalone-Linux-v${VER}.tar.gz`;
const zipPath = path.join(DIST, zipName);
const tgzPath = path.join(DIST, tgzName);

execFileSync('zip', ['-r', '-q', zipPath, STAGE_NAME], { cwd: DIST });
execFileSync('tar', ['-czf', tgzPath, STAGE_NAME], { cwd: DIST });
fs.rmSync(STAGE, { recursive: true, force: true });

const sums = [
  `${sha256(zipPath)}  ${zipName}`,
  `${sha256(tgzPath)}  ${tgzName}`,
].join('\n') + '\n';
fs.writeFileSync(path.join(DIST, 'SHA256SUMS.txt'), sums, 'utf8');

console.log(JSON.stringify({
  ok: true,
  version: VER,
  artifacts: [
    { name: zipName, path: zipPath, bytes: fs.statSync(zipPath).size, sha256: sha256(zipPath) },
    { name: tgzName, path: tgzPath, bytes: fs.statSync(tgzPath).size, sha256: sha256(tgzPath) },
  ],
}, null, 2));
