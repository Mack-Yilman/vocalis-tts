// Publicación de Vocalis TTS en pasos que se detienen en el primer fallo (nivel 0).
//
//   node scripts/release.mjs version 1.7.0     sube la versión en manifest.json y package.json, y corre npm test
//   node scripts/release.mjs etiqueta 1.7.0    etiqueta anotada (sin «v»: Obsidian la exige así) y push de la etiqueta
//   node scripts/release.mjs publica 1.7.0 <notas.md>
//        tras fusionar el PR: comprueba que la etiqueta está en main, crea la release con los 4 archivos, la descarga
//        y la compara byte a byte con los locales
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = ['main.js', 'manifest.json', 'styles.css', 'scripts/vocalis-setup.cmd'];
const [step, version, notes] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(version || '')) {
  console.error('Uso: node scripts/release.mjs version|etiqueta|publica X.Y.Z [notas.md]');
  process.exit(1);
}
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();

function setVersion(file) {
  const p = path.join(root, file);
  const text = fs.readFileSync(p, 'utf8');
  const next = text.replace(/("version":\s*")[^"]+/, `$1${version}`);
  if (next === text && !text.includes(`"version": "${version}"`)) throw new Error(`sin campo version en ${file}`);
  fs.writeFileSync(p, next);
}

if (step === 'version') {
  setVersion('manifest.json');
  setVersion('package.json');
  run('npm test', [], { shell: true }); // npm es un .cmd en Windows: necesita shell (sin argumentos sueltos)
  console.log(`versión ${version} en manifest.json y package.json; npm test ok`);
} else if (step === 'etiqueta') {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  if (manifest.version !== version) throw new Error(`manifest.json dice ${manifest.version}`);
  if (run('git', ['status', '--porcelain', '--untracked-files=no'])) throw new Error('hay cambios sin commit');
  run('git', ['tag', '-a', version, '-m', `Vocalis TTS ${version}`]);
  run('git', ['push', 'origin', version]);
  console.log(`etiqueta ${version} en ${run('git', ['rev-parse', '--short', `${version}^{commit}`])} y subida`);
} else if (step === 'publica') {
  if (!notes || !fs.existsSync(notes)) throw new Error('falta el archivo de notas');
  run('git', ['fetch', 'origin', 'main', '--tags']);
  run('git', ['merge-base', '--is-ancestor', version, 'origin/main']); // Falla si la etiqueta no llegó a main
  run('gh', ['release', 'create', version, ...ASSETS, '--title', version, '--verify-tag', '--notes-file', notes]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vocalis-release-'));
  try {
    run('gh', ['release', 'download', version, '-D', dir]);
    for (const asset of ASSETS) {
      const local = fs.readFileSync(path.join(root, asset));
      const remote = fs.readFileSync(path.join(dir, path.basename(asset)));
      if (!local.equals(remote)) throw new Error(`${asset} publicado difiere del local`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(`release ${version} publicada; los ${ASSETS.length} archivos coinciden con los locales`);
} else {
  console.error(`paso desconocido: ${step}`);
  process.exit(1);
}
