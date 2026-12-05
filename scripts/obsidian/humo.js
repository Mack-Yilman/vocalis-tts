// Humo: el plugin carga, lista escenas y no hay errores de consola nuevos
(async () => {
  const p = app.plugins.plugins['vocalis-tts'];
  window.__vx = { done: false };
  try {
    const scenes = await p.listScenes();
    window.__vx = { done: true, version: p.manifest.version, escenas: scenes.length };
  } catch (e) {
    window.__vx = { done: true, error: String(e && e.stack || e) };
  }
})()
