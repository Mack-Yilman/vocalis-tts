// Prueba en Obsidian real: copia el plugin al vault, lo recarga y corre un guion de scripts/obsidian/.
// Uso: node scripts/obsidian-prueba.mjs <guion> [--sin-copiar] [--espera <s>]
// El vault sale de VOCALIS_VAULT o del vault abierto en obsidian.json. Requiere Obsidian abierto y su CLI (obsidian.cmd).
// El guion deja su avance en window.__vx = { done, ... }; este script lo espera y lo imprime como JSON.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith('--'));
if (!name) {
  console.error('Uso: node scripts/obsidian-prueba.mjs <guion> [--sin-copiar] [--espera <s>]');
  process.exit(1);
}
const guion = path.join(root, 'scripts', 'obsidian', name.endsWith('.js') ? name : `${name}.js`);
if (!fs.existsSync(guion)) throw new Error(`No existe el guion ${guion}`);
const waitS = Number(args[args.indexOf('--espera') + 1]) || 300;

function vaultPath() {
  if (process.env.VOCALIS_VAULT) return process.env.VOCALIS_VAULT;
  const conf = JSON.parse(fs.readFileSync(path.join(process.env.APPDATA || os.homedir(), 'obsidian', 'obsidian.json'), 'utf8'));
  const vaults = Object.values(conf.vaults || {});
  const open = vaults.find((v) => v.open) || vaults[0];
  if (!open) throw new Error('No hay vault en obsidian.json: usa VOCALIS_VAULT');
  return open.path;
}

// cmd.exe interpreta los > y | del código: el código va en un archivo y eval solo lo lee
function evalFile(file) {
  const target = file.replace(/\\/g, '/');
  if (/['"%^&|<>]/.test(target)) throw new Error(`Ruta no admitida por cmd.exe: ${target}`);
  const r = spawnSync(`obsidian.cmd eval "code=eval(require('fs').readFileSync('${target}','utf8'))"`, { encoding: 'utf8', shell: true });
  const out = `${r.stdout || ''}${r.stderr || ''}`.trim();
  if (r.status !== 0 || /^Error/m.test(out)) throw new Error(`obsidian eval falló: ${out.slice(-800)}`);
  return out.replace(/^=>\s*/, '');
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vocalis-prueba-'));
const writeTmp = (file, text) => {
  const p = path.join(tmp, file);
  fs.writeFileSync(p, text);
  return p;
};

try {
  if (!args.includes('--sin-copiar')) {
    const dir = path.join(vaultPath(), '.obsidian', 'plugins', 'vocalis-tts');
    for (const f of ['main.js', 'styles.css', 'manifest.json']) fs.copyFileSync(path.join(root, f), path.join(dir, f));
  }
  evalFile(writeTmp('recargar.js', `(async () => {
    window.__vx = { done: false };
    await app.plugins.disablePlugin('vocalis-tts');
    await app.plugins.loadManifests();
    await app.plugins.enablePlugin('vocalis-tts');
    return app.plugins.plugins['vocalis-tts'].manifest.version;
  })()`));
  evalFile(guion);
  const poll = writeTmp('estado.js', 'JSON.stringify(window.__vx || null)');
  const until = Date.now() + waitS * 1000;
  let state = null;
  while (Date.now() < until) {
    state = JSON.parse(evalFile(poll));
    if (state && state.done) break;
    spawnSync(process.execPath, ['-e', 'setTimeout(() => {}, 1000)']);
  }
  console.log(JSON.stringify(state, null, 2));
  process.exit(state && state.done && !state.error ? 0 : 1);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
