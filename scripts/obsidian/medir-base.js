// Medición leyendo con Fantasía cinemática: CPU del proceso de Obsidian (renderer), memoria JS y huecos entre frases.
// Metas (1.6.0): CPU < 2 %, < 60 MB extra, huecos < 25 ms. Volumen casi nulo. Crea y borra zz-vocalis-medir-base.md.
(async () => {
  window.__vx = { done: false };
  const p = app.plugins.plugins['vocalis-tts'];
  const path = 'zz-vocalis-medir-base.md';
  const restore = [];
  const out = {};
  try {
    const parrafo = 'Aquella noche un trueno partió el cielo y los caballos relincharon en el establo. '
      + 'El viejo mago levantó su bastón y murmuró un hechizo antiguo. Nadie se movió durante un largo rato. ';
    const text = '---\nvocalis-perfil: ninguno\n---\n# Capítulo 1\n\n' + parrafo.repeat(4) + '\n\n# Capítulo 2\n\n' + parrafo.repeat(4);
    const file = app.vault.getAbstractFileByPath(path) || await app.vault.create(path, text);
    await new Promise((r) => setTimeout(r, 800));
    const pack = p.readAmbiencePack();
    const fallback = pack && require('path').join(p.ambienceDir(), Object.values(pack.ambience)[0].file);
    const origSfx = p.sfxFile;
    p.sfxFile = (id) => origSfx.call(p, id) || fallback;
    restore.push(() => { p.sfxFile = origSfx; });
    const origVol = p.profileVolume;
    p.profileVolume = () => 0.0005;
    restore.push(() => { p.profileVolume = origVol; });

    const heap0 = performance.memory.usedJSHeapSize;
    const leaf = app.workspace.getLeaf(true);
    await leaf.openFile(file);
    // Hueco = de que termina una frase a que la siguiente ya suena (play() resuelto); medido en el propio play()
    const gaps = [];
    let endedAt = 0;
    const origPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this === p.currentAudio) {
        this.volume = 0.0001;
        if (!this.__vx) {
          this.__vx = true;
          this.addEventListener('ended', () => { endedAt = performance.now(); });
        }
        return origPlay.call(this).then((v) => {
          if (endedAt) gaps.push({ ms: +(performance.now() - endedAt).toFixed(1), i: p.currentIndex });
          endedAt = 0;
          return v;
        });
      }
      return origPlay.call(this);
    };
    restore.push(() => { HTMLMediaElement.prototype.play = origPlay; });
    const watch = setInterval(() => {}, 1000);
    await p.startReadingSession(leaf.view, false);
    await new Promise((r) => setTimeout(r, 3000)); // Que cargue el fondo antes de medir
    const cpu0 = process.cpuUsage();
    const t0 = performance.now();
    while (p.isPlaying && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 250));
    const cpu = process.cpuUsage(cpu0);
    const wall = (performance.now() - t0) * 1000;
    clearInterval(watch);
    out.cpuPct = +((100 * (cpu.user + cpu.system)) / wall / require('os').cpus().length).toFixed(2);
    out.cpuPctUnNucleo = +((100 * (cpu.user + cpu.system)) / wall).toFixed(1);
    out.heapExtraMB = +((performance.memory.usedJSHeapSize - heap0) / 1048576).toFixed(1);
    const ms = gaps.map((g) => g.ms).sort((a, b) => a - b);
    out.huecosMs = { n: ms.length, mediana: ms[Math.floor(ms.length / 2)], max: ms[ms.length - 1], lentos: gaps.filter((g) => g.ms > 25) };
    out.efectosEnCache = p.ambience.sfxBuffers.size;
    p.stopPlayback();
    leaf.detach();
    window.__vx = Object.assign({ done: true }, out);
  } catch (e) {
    window.__vx = Object.assign({ done: true, error: String((e && e.stack) || e) }, out);
  } finally {
    for (const r of restore) r();
    const f = app.vault.getAbstractFileByPath(path);
    if (f) await app.vault.delete(f);
  }
})()
