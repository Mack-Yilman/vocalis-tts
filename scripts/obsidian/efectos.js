// Efectos en la lectura real: el efecto se programa en el % de la frase donde está la palabra, el ducking baja y sube,
// y pausar cancela lo programado. Sin paquete de efectos usa un ambiente instalado como efecto de prueba.
// Volumen casi nulo (voz y fondo). Crea y borra zz-vocalis-cine.md.
(async () => {
  window.__vx = { done: false };
  const p = app.plugins.plugins['vocalis-tts'];
  const amb = p.ambience;
  const path = 'zz-vocalis-cine.md';
  const out = { programados: [], efectos: [], duck: [] };
  const restore = [];
  const patch = (obj, name, fn) => {
    const orig = obj[name];
    obj[name] = fn(orig.bind(obj));
    restore.push(() => { obj[name] = orig; });
  };
  try {
    const text = '---\nvocalis-perfil: fantasía\n---\n# Capítulo 1\n\nAquella noche, de repente, un trueno partió el cielo sobre la torre.\n\n'
      + 'Nadie dijo nada durante un largo rato.\n\n# Capítulo 2\n\nAl alba, la campana %%sfx: campana%% sonó tres veces.';
    const file = app.vault.getAbstractFileByPath(path) || await app.vault.create(path, text);
    await new Promise((r) => setTimeout(r, 800));
    // Efecto de prueba: el primer ambiente del paquete, si no hay efectos reales
    const pack = p.readAmbiencePack();
    const fallback = pack && require('path').join(p.ambienceDir(), Object.values(pack.ambience)[0].file);
    out.paqueteConEfectos = !!(pack && pack.sfx);
    patch(p, 'sfxFile', (orig) => (id) => orig(id) || fallback);
    patch(p, 'profileVolume', () => () => 0.0005);
    patch(amb, 'schedule', (orig) => (events, f) => {
      out.programados.push({ now: +amb.ctx.currentTime.toFixed(3), frase: p.currentIndex, events: events.map((e) => ({ type: e.type, id: e.id, at: +(e.at - amb.ctx.currentTime).toFixed(3), value: e.value })) });
      return orig(events, f);
    });
    patch(amb, 'playSfx', (orig) => (fileArg, at) => {
      out.efectos.push({ frase: p.currentIndex, enS: +(at - amb.ctx.currentTime).toFixed(3) });
      return orig(fileArg, at);
    });
    const leaf = app.workspace.getLeaf(true);
    await leaf.openFile(file);
    await p.startReadingSession(leaf.view, false);
    const audioQuiet = setInterval(() => { if (p.currentAudio) p.currentAudio.volume = 0.0001; }, 50);
    // Frase del trueno: cuando su efecto esté programado, pausar y ver que se cancela
    const t0 = Date.now();
    while (Date.now() - t0 < 60000 && !out.efectos.some((e) => e.frase === 1)) await new Promise((r) => setTimeout(r, 100));
    out.duck.push({ trasVoz: +amb.duck.gain.value.toFixed(2) });
    out.pendientesAntesDePausa = amb.sfxToken;
    p.pausePlayback();
    out.programadosTrasPausa = amb.scheduled.size;
    out.tokenCambio = amb.sfxToken !== out.pendientesAntesDePausa;
    await new Promise((r) => setTimeout(r, 1000));
    p.resumePlayback();
    // Revisión de Neon (2): pasar a un perfil sin ducking con el fondo atenuado lo devuelve a su nivel
    await new Promise((r) => setTimeout(r, 600));
    amb.duck.gain.cancelScheduledValues(amb.ctx.currentTime);
    amb.duck.gain.setValueAtTime(0.5, amb.ctx.currentTime);
    await new Promise((r) => setTimeout(r, 100));
    out.duckAntesDeCambiar = +amb.duck.gain.value.toFixed(2);
    p.settings.profileByNote[path] = 'estudio';
    p.startAmbience();
    await new Promise((r) => setTimeout(r, 1500));
    out.duckTrasEstudio = +amb.duck.gain.value.toFixed(2);
    delete p.settings.profileByNote[path];
    p.startAmbience();
    // Seguir hasta el final
    while (Date.now() - t0 < 120000 && p.isPlaying) await new Promise((r) => setTimeout(r, 200));
    clearInterval(audioQuiet);
    out.terminado = !p.isPlaying;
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
