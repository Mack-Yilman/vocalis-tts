// Deja el panel de Vocalis a la vista (para una captura) y devuelve el rectángulo de su tarjeta
(async () => {
  window.__vx = { done: false };
  const p = app.plugins.plugins['vocalis-tts'];
  await p.activatePlayerView();
  const leaf = app.workspace.getLeavesOfType('vocalis-player-view')[0] || app.workspace.getLeavesOfType(p.playerViewType || '')[0];
  if (leaf) app.workspace.revealLeaf(leaf);
  p.updatePlayerUI();
  await new Promise((r) => setTimeout(r, 500));
  const card = document.querySelector('.vocalis-card');
  const r = card && card.getBoundingClientRect();
  window.__vx = { done: true, tarjeta: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
})()
