// Perfiles: prioridad (panel > frontmatter > carpeta > predeterminado), escena del perfil y cuadrícula del panel.
// Crea y borra la nota zz-vocalis-cine.md; restaura los ajustes que toca.
(async () => {
  window.__vx = { done: false };
  const p = app.plugins.plugins['vocalis-tts'];
  const s = p.settings;
  const saved = { def: s.profileDefault, rules: s.folderScenes.slice(), byNote: Object.assign({}, s.profileByNote), sceneByNote: Object.assign({}, s.sceneByNote) };
  const path = 'zz-vocalis-cine.md';
  const out = {};
  try {
    const text = '---\nvocalis-perfil: fantasía\n---\n# Capítulo 1\n\nUn trueno partió el cielo.\n%%sfx: campana%%\nSonó la torre.\n\n# Capítulo 2\n\nFin.';
    const existing = app.vault.getAbstractFileByPath(path);
    const file = existing || await app.vault.create(path, text);
    await new Promise((r) => setTimeout(r, 800)); // metadataCache
    out.frontmatter = p.profileKeyFor(file);
    out.escenaDelPerfil = p.sceneKeyFor(file);
    s.profileByNote[path] = 'estudio';
    out.panelGana = p.profileKeyFor(file);
    delete s.profileByNote[path];
    const sentences = p.constructor.internals.parseSentences(text, 'es');
    out.frases = sentences.map((x) => ({ t: x.clean, h: x.heading, cap: x.chapter, cues: x.cues.map((c) => c.id) }));
    s.profileDefault = 'novela';
    out.predeterminadoSinNota = p.profileKeyFor(null);
    // Revisión de Neon (4): regla de subcarpeta «escena del perfil» tapa la escena de la carpeta padre
    const nested = await app.vault.create('zz-vocalis-libros/fantasia/cap.md', 'Hola.').catch(async () => {
      await app.vault.createFolder('zz-vocalis-libros/fantasia').catch(() => {});
      return app.vault.create('zz-vocalis-libros/fantasia/cap.md', 'Hola.');
    });
    s.folderScenes = [{ folder: 'zz-vocalis-libros', scene: 'pack:lluvia', profile: 'estudio' }, { folder: 'zz-vocalis-libros/fantasia', scene: '', profile: 'fantasia' }];
    out.anidadas = { perfil: p.profileKeyFor(nested), escena: p.sceneKeyFor(nested) };
    await app.vault.delete(app.vault.getAbstractFileByPath('zz-vocalis-libros'), true);
    // Panel: cuadrícula de 4 chips del mismo ancho
    await p.activatePlayerView();
    const grid = document.querySelector('.vocalis-chips-grid');
    const chips = grid ? [...grid.querySelectorAll('.vocalis-chip')] : [];
    out.cuadricula = grid ? getComputedStyle(grid).display : null;
    out.anchos = chips.map((c) => Math.round(c.getBoundingClientRect().width));
    out.altos = chips.map((c) => Math.round(c.getBoundingClientRect().height));
    out.textos = chips.map((c) => c.innerText.replace(/\n/g, ' | '));
    window.__vx = Object.assign({ done: true }, out);
  } catch (e) {
    window.__vx = Object.assign({ done: true, error: String((e && e.stack) || e) }, out);
  } finally {
    s.profileDefault = saved.def;
    s.folderScenes = saved.rules;
    s.profileByNote = saved.byNote;
    s.sceneByNote = saved.sceneByNote;
    await p.saveSettings();
    const f = app.vault.getAbstractFileByPath(path);
    if (f) await app.vault.delete(f);
  }
})()
