// Exportar un capítulo con «Incluir fondo» y perfil Fantasía: el WAV sale estéreo a 44,1 kHz, sin .part, con la
// duración esperada, y los efectos (de prueba, si no hay paquete) suenan en la mezcla. Borra la nota y lo exportado.
(async () => {
  window.__vx = { done: false };
  const p = app.plugins.plugins['vocalis-tts'];
  const fs = require('fs');
  const nodePath = require('path');
  const path = 'zz-vocalis-cine.md';
  const out = {};
  const restore = [];
  try {
    const text = '---\nvocalis-perfil: fantasía\n---\n# Capítulo 1\n\nAquella noche, de repente, un trueno partió el cielo sobre la torre.\n\n'
      + 'Nadie dijo nada durante un largo rato.\n\n# Capítulo 2\n\nAl alba, la campana %%sfx: campana%% sonó tres veces.';
    const file = app.vault.getAbstractFileByPath(path) || await app.vault.create(path, text);
    await new Promise((r) => setTimeout(r, 800));
    const pack = p.readAmbiencePack();
    const fallback = pack && nodePath.join(p.ambienceDir(), Object.values(pack.ambience)[0].file);
    const origSfx = p.sfxFile;
    const asked = [];
    p.sfxFile = (id) => { asked.push(id); return origSfx.call(p, id) || fallback; };
    restore.push(() => { p.sfxFile = origSfx; });
    const data = await p.prepareExport(file);
    out.capitulos = data.chapters.map((c) => c.title);
    const t0 = Date.now();
    await p.runExport(data, [0], false, true);
    out.segundos = Math.round((Date.now() - t0) / 100) / 10;
    out.efectosPedidos = asked;
    const dir = nodePath.join(p.exportDir(), 'zz-vocalis-cine');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    out.archivos = files;
    const wav = files.find((f) => f.endsWith('.wav'));
    if (wav) {
      const buf = fs.readFileSync(nodePath.join(dir, wav));
      out.canales = buf.readUInt16LE(22);
      out.hz = buf.readUInt32LE(24);
      out.duracionS = Math.round((buf.readUInt32LE(40) / (buf.readUInt32LE(28))) * 10) / 10;
    }
    fs.rmSync(dir, { recursive: true, force: true });
    window.__vx = Object.assign({ done: true }, out);
  } catch (e) {
    window.__vx = Object.assign({ done: true, error: String((e && e.stack) || e) }, out);
  } finally {
    for (const r of restore) r();
    const f = app.vault.getAbstractFileByPath(path);
    if (f) await app.vault.delete(f);
  }
})()
