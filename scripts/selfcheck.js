// Comprobación sin Obsidian de la lógica pura de main.js. Uso: npm test
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');

class Stub {}
const decoration = { mark: () => ({ range: () => ({}) }), none: {}, set: () => ({}) };
const mocks = {
  obsidian: {
    Plugin: Stub, PluginSettingTab: Stub, ItemView: Stub, Setting: Stub, Notice: Stub, MarkdownView: Stub, TFile: Stub,
    Menu: Stub, Modal: Stub,
    setIcon() {}, getLanguage: () => 'es'
  },
  '@codemirror/state': { StateField: { define: (spec) => spec }, StateEffect: { define: () => ({}) } },
  '@codemirror/view': { Decoration: decoration, EditorView: { decorations: { from: () => ({}) } } }
};
const realLoad = Module._load;
Module._load = (request, ...rest) => mocks[request] || realLoad(request, ...rest);

const mainPath = path.join(__dirname, '..', 'main.js');
const {
  ENGINE_BUNDLE, STRINGS, t, UI_LANG, trimWav, matchAlnum, parseSentences,
  sanitizeFileName, wavHeader, wavPcm, chapterRanges, chapterLevel, currentChapterIndex, exportWorkerCount, normalizeName
} = require(mainPath).internals;

// --- Idiomas: mismas claves y ningún t() sin definir
assert.strictEqual(UI_LANG, 'es');
assert.deepStrictEqual(Object.keys(STRINGS.en).sort(), Object.keys(STRINGS.es).sort());
const source = fs.readFileSync(mainPath, 'utf8');
for (const [, key] of source.matchAll(/\bt\('(\w+)'/g)) {
  if (key !== 'clave') assert.ok(STRINGS.es[key], `t() sin clave: ${key}`);
}
for (const [, key] of source.matchAll(/nameKey: '(\w+)'/g)) assert.ok(STRINGS.es[key], `voz sin clave: ${key}`);
assert.strictEqual(t('panelProgressSubtitle', { current: 1, total: 2, percent: 50 }), 'Frase 1 de 2 · 50 %');

// --- Funciona sin red
for (const banned of [/\bfetch\s*\(/, /\brequestUrl\b/, /XMLHttpRequest/, /WebSocket/]) {
  assert.ok(!banned.test(source), `main.js no debe usar la red: ${banned}`);
}

// --- Instalador y plugin de acuerdo; cada voz del instalador existe en el catálogo
const setupText = fs.readFileSync(path.join(__dirname, 'vocalis-setup.cmd'), 'utf8');
assert.ok(setupText.includes(`$bundle = '${ENGINE_BUNDLE}'`), 'ENGINE_BUNDLE distinto de $bundle en el instalador');
const setupVoices = [...setupText.matchAll(/path = '[^']*\/([^'/]+)'/g)].map((m) => m[1]);
assert.strictEqual(setupVoices.length, 2);
for (const voice of setupVoices) assert.ok(source.includes(`modelFile: '${voice}.onnx'`), `voz sin catálogo: ${voice}`);
// Nombres de dispositivo de Windows: no pueden ser carpeta ni archivo
assert.strictEqual(sanitizeFileName('CON'), '_CON');
assert.strictEqual(sanitizeFileName('nul.txt'), '_nul.txt');
assert.strictEqual(sanitizeFileName('Consejos'), 'Consejos');
// Paquete de sonidos de fondo: versión y SHA-256 fijos, descargado de vocalis-engine con esa misma versión
assert.match(setupText, /\$ambienceSha = '[0-9a-f]{64}'/, 'falta el SHA-256 del paquete de sonidos');
const ambienceVersion = (setupText.match(/\$ambienceVersion = '(ambience-[\w.-]+)'/) || [])[1];
assert.ok(ambienceVersion, 'falta $ambienceVersion en el instalador');

// --- trimWav: 22050 Hz; 100 ms de silencio, 200 ms de voz, 100 ms de silencio
function wav(samples, rate = 22050) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples.length * 2, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(samples.length * 2, 40);
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(v, i * 2));
  return Buffer.concat([header, data]);
}
const rate = 22050;
const ms = (n) => Math.round((rate * n) / 1000);
const voiced = [...Array(ms(100)).fill(0), ...Array(ms(200)).fill(5000), ...Array(ms(100)).fill(0)];
const trimmed = trimWav(wav(voiced), 50, 300, 10);
const trimmedSamples = trimmed.readUInt32LE(40) / 2;
assert.strictEqual(trimmedSamples, ms(10) + ms(200) + ms(10) + ms(50));
assert.strictEqual(trimmed.readUInt32LE(4) + 8, trimmed.length);
assert.strictEqual(trimmed.length, 44 + trimmedSamples * 2);
assert.strictEqual(trimmed.readInt16LE(44 + ms(10) * 2), 5000);
assert.strictEqual(trimmed.readInt16LE(trimmed.length - 2), 0);
const silent = wav(Array(100).fill(0));
assert.strictEqual(trimWav(silent, 50), silent);

// --- matchAlnum: ignora marcas, signos y mayúsculas; devuelve posiciones originales
assert.deepStrictEqual(matchAlnum('Antes. Hola, mundo. Después', 'hola mundo'), [7, 19]);
assert.deepStrictEqual(matchAlnum('Uno dos', 'tres'), null);
assert.deepStrictEqual(matchAlnum('Uno', '...'), null);
const longSentence = 'Esta es una frase bastante larga con una nota en medio y un final distinto';
const withFootnote = longSentence.replace('nota en', 'nota 3 en');
assert.deepStrictEqual(matchAlnum(`X ${withFootnote} Y`, longSentence), [2, 2 + withFootnote.length]);
assert.ok(matchAlnum('a|b|c', 'a, b, c'));

// --- parseSentences: fin de párrafo y frontmatter
const parsed = parseSentences('---\ntitle: x\n---\nUna frase. Otra frase.\n\nNuevo párrafo.\nSin línea en blanco.', 'es');
assert.deepStrictEqual(parsed.map((p) => p.clean), ['Una frase.', 'Otra frase.', 'Nuevo párrafo.', 'Sin línea en blanco.']);
assert.deepStrictEqual(parsed.map((p) => !!p.paragraphEnd), [false, true, false, false]);
assert.strictEqual(parsed[2].from.line, 5);

// --- sanitizeFileName: caracteres inválidos, puntos/espacios finales, emojis y longitud
assert.strictEqual(sanitizeFileName('a\\b/c:d*e?f"g<h>i|j\u0000k\u001fl'), 'a b c d e f g h i j k l');
assert.strictEqual(sanitizeFileName('  Capítulo 1...   '), 'Capítulo 1');
assert.strictEqual(sanitizeFileName('a'.repeat(79) + '🐉z'), 'a'.repeat(79) + '🐉');
assert.strictEqual(sanitizeFileName(''), 'audio');
assert.strictEqual(sanitizeFileName('  ...  '), 'audio');
assert.strictEqual(sanitizeFileName('Año Nuevo: Canción'), 'Año Nuevo Canción');

// --- wavHeader y wavPcm
const hdr = wavHeader(1000, 22050, 2);
assert.strictEqual(hdr.length, 44);
assert.strictEqual(hdr.toString('ascii', 0, 4), 'RIFF');
assert.strictEqual(hdr.readUInt32LE(4), 36 + 1000);
assert.strictEqual(hdr.readUInt16LE(22), 2);
assert.strictEqual(hdr.readUInt32LE(24), 22050);
assert.strictEqual(hdr.readUInt32LE(28), 22050 * 2 * 2);
assert.strictEqual(hdr.readUInt16LE(32), 2 * 2);
assert.strictEqual(hdr.readUInt32LE(40), 1000);

const pcm = wavPcm(wav([100, -200, 300], 16000));
assert.strictEqual(pcm.rate, 16000);
assert.strictEqual(pcm.data.length, 6);
assert.strictEqual(pcm.data.readInt16LE(0), 100);
assert.strictEqual(pcm.data.readInt16LE(2), -200);
assert.strictEqual(pcm.data.readInt16LE(4), 300);

// --- chapterRanges, chapterLevel y currentChapterIndex
const chSentences = parseSentences([
  'Intro antes.',
  '',
  '',
  'Frase uno.',
  '',
  'Frase dos.',
  '',
  'Frase sub.',
  ''
].join('\n'), 'es');
assert.deepStrictEqual(chapterRanges([], chSentences), []);
const chapters = chapterRanges([
  { heading: 'Libro', level: 1, line: 1 },
  { heading: 'Uno', level: 2, line: 2 },
  { heading: 'Dos', level: 2, line: 4 },
  { heading: 'Sub', level: 3, line: 6 },
  { heading: 'Vacío', level: 2, line: 8 }
], chSentences);
assert.deepStrictEqual(chapters, [
  { title: 'Libro', level: 1, start: 1, end: 4 },
  { title: 'Uno', level: 2, start: 1, end: 2 },
  { title: 'Dos', level: 2, start: 2, end: 4 },
  { title: 'Sub', level: 3, start: 3, end: 4 }
]);
assert.strictEqual(chapterLevel(chapters), 2);
assert.strictEqual(currentChapterIndex(chapters, 0), -1);
assert.strictEqual(currentChapterIndex(chapters, 1), 1);
assert.strictEqual(currentChapterIndex(chapters, 2), 2);
assert.strictEqual(currentChapterIndex(chapters, 3), 2);

// --- exportWorkerCount
const GB = 1024 ** 3;
assert.strictEqual(exportWorkerCount('auto', 6, 8 * GB), 1);
assert.strictEqual(exportWorkerCount('auto', 8, 16 * GB), 2);
assert.strictEqual(exportWorkerCount('eco', 16, 64 * GB), 1);
assert.strictEqual(exportWorkerCount('max', 2, 4 * GB), 2);

// --- normalizeName
assert.strictEqual(normalizeName('Fantasía ÉPICA '), 'fantasia epica');

// --- Modo cinemático: comentarios, marcas, efectos automáticos y línea de tiempo
const { stripComments, sfxCue, allowCue, sentenceTimeline, PROFILES, DUCK_GAIN } = require(mainPath).internals;
const stripped = stripComments('Hola %%nota\nprivada%% fin. %%sfx: Trueno%%');
assert.strictEqual(stripped.text.length, 'Hola %%nota\nprivada%% fin. %%sfx: Trueno%%'.length);
assert.ok(!/nota|privada|sfx/.test(stripped.text) && stripped.text.includes('\n'));
assert.deepStrictEqual(stripped.marks, [{ index: 27, id: 'trueno' }]);
// Los comentarios ya no se leen en voz alta
assert.deepStrictEqual(parseSentences('Uno %%secreto%% dos.\n\n%%a\nb%%\n\nTres.', 'es').map((p) => p.clean), ['Uno dos.', 'Tres.']);

const dict = { trueno: { es: ['truenos?', 'tronó'], en: ['thunder'] }, tormenta: { es: ['tormenta(?! de ideas)'] } };
const thunder = 'Y entonces un trueno partió el cielo';
assert.deepStrictEqual(sfxCue(thunder, 'es', dict), { id: 'trueno', ratio: thunder.indexOf('trueno') / thunder.length, auto: true });
assert.strictEqual(sfxCue('Una tormenta de ideas', 'es', dict), null);
assert.strictEqual(sfxCue('Atronador', 'es', dict), null); // Sin límite de palabra no dispara
assert.strictEqual(sfxCue('Thunder rolled', 'es', dict), null); // El idioma de la voz manda
assert.strictEqual(sfxCue('Thunder rolled', 'en', dict).id, 'trueno');

// Marcas: en su línea → frase siguiente con ratio 0 (y reemplaza al automático); %%sfx: no%% apaga lo automático
const marked = parseSentences('Primera.\n%%sfx: campana%%\nSegunda frase.\n\n# Cap 1\n\nTexto.\n\n# Cap 2\n\nMás.', 'es');
assert.deepStrictEqual(marked[1].cues, [{ id: 'campana', ratio: 0 }]);
assert.deepStrictEqual(marked.map((s) => s.chapter), [false, false, true, false, true, false]);
const inline = parseSentences('Abrió la puerta %%sfx: puerta%% y entró.', 'es')[0].cues[0];
assert.ok(inline.id === 'puerta' && inline.ratio > 0.3 && inline.ratio < 0.6);

const state = {};
assert.ok(allowCue({ auto: true }, 0, state) && !allowCue({ auto: true }, 10, state) && allowCue({ auto: true }, 21, state));
assert.ok(allowCue({ auto: false }, 22, state)); // Las marcas no esperan

const timeline = sentenceTimeline({ cues: [{ id: 'trueno', ratio: 0.5, auto: true }], paragraphEnd: true }, 4, PROFILES.fantasia, {}, 10);
assert.deepStrictEqual(timeline, [
  { type: 'duck', at: 10, value: DUCK_GAIN, seconds: 0.3 },
  { type: 'duck', at: 14, value: 1, seconds: 1.5 },
  { type: 'sfx', id: 'trueno', at: 12 }
]);
assert.deepStrictEqual(sentenceTimeline({ cues: [{ id: 'trueno', ratio: 0.5, auto: true }] }, 4, PROFILES.estudio, {}), []);
assert.deepStrictEqual(sentenceTimeline({ heading: 2, chapter: true, cues: [] }, 2, PROFILES.fantasia, {}).map((e) => e.type), ['duck', 'stinger']);

// Corpus del diccionario real: las trampas no disparan y cada positiva da su efecto
const { SFX_WORDS } = require(mainPath).internals;
const corpus = JSON.parse(fs.readFileSync(path.join(__dirname, 'sfx-corpus.json'), 'utf8'));
for (const lang of ['es', 'en']) {
  for (const phrase of corpus.trampas[lang]) {
    const cue = sfxCue(phrase, lang);
    assert.strictEqual(cue, null, `trampa ${lang} disparó ${cue && cue.id}: ${phrase}`);
  }
  for (const { frase, id } of corpus.positivas[lang]) {
    const cue = sfxCue(frase, lang);
    assert.ok(cue && cue.id === id, `${lang} esperaba ${id}, dio ${cue && cue.id}: ${frase}`);
  }
}
assert.ok(Object.keys(SFX_WORDS).length >= 30);
for (const key of ['none', 'estudio', 'autoayuda', 'novela', 'fantasia']) {
  assert.ok(STRINGS.es[`profile${key[0].toUpperCase()}${key.slice(1)}`], `perfil sin nombre: ${key}`);
}

// --- Modo cinemático (casos borde y mezcla)
const { applyDuck, ExportMixer } = require(mainPath).internals;

// 1. stripComments: sin cerrar, dos en línea, espacios/mayúsculas, guion y comentario normal
const unclosed = stripComments('Hola %%sin cerrar');
assert.strictEqual(unclosed.text, 'Hola %%sin cerrar');
assert.deepStrictEqual(unclosed.marks, []);

const twoInLine = stripComments('A %%uno%% B %%sfx: trueno%% C');
assert.strictEqual(twoInLine.text.length, 'A %%uno%% B %%sfx: trueno%% C'.length);
assert.ok(!/uno|sfx|trueno/.test(twoInLine.text) && twoInLine.text.startsWith('A ') && twoInLine.text.endsWith(' C'));
assert.deepStrictEqual(twoInLine.marks, [{ index: 12, id: 'trueno' }]);

const spacedMark = stripComments('%% SFX : Trueno %%');
assert.deepStrictEqual(spacedMark.marks, [{ index: 0, id: 'trueno' }]);

const hyphenMark = stripComments('%%sfx: puerta-golpe%%');
assert.deepStrictEqual(hyphenMark.marks, [{ index: 0, id: 'puerta-golpe' }]);

const plainComment = stripComments('Texto %%solo nota%% fin');
assert.deepStrictEqual(plainComment.marks, []);
assert.ok(!/solo|nota/.test(plainComment.text));

// 2. parseSentences: %%sfx: no%%, marca al final, ## con varios #, y %% en frontmatter
const sfxOff = parseSentences('%%sfx: no%%\nUn trueno.\n%%sfx: campana%%\nOtra frase.', 'es');
assert.deepStrictEqual(sfxOff[0].cues, []);
assert.deepStrictEqual(sfxOff[1].cues, [{ id: 'campana', ratio: 0 }]);

const trailingMark = parseSentences('Hola mundo.\n%%sfx: trueno%%', 'es');
assert.strictEqual(trailingMark.length, 1);
assert.deepStrictEqual(trailingMark[0].cues, []);

const mixedHeadings = parseSentences('# Uno\n\nTexto.\n\n## Sub\n\nMás.\n\n# Dos\n\nFin.', 'es');
assert.deepStrictEqual(mixedHeadings.map((s) => s.chapter), [true, false, false, false, true, false]);

const fmComments = parseSentences('---\nnote: "%%sin cerrar"\nsfx: "%%sfx: trueno%%"\n---\nHola mundo.', 'es');
assert.strictEqual(fmComments.length, 1);
assert.strictEqual(fmComments[0].clean, 'Hola mundo.');
assert.deepStrictEqual(fmComments[0].cues, []);
assert.strictEqual(fmComments[0].from.line, 4);

// 3. sfxCue: tilde al inicio y mayúsculas, dos efectos en una frase, ratio 0 al abrir
const accentedStart = sfxCue('TRONÓ en el cielo', 'es');
assert.deepStrictEqual(accentedStart, { id: 'trueno', ratio: 0, auto: true });
assert.deepStrictEqual(sfxCue('TRUENO en la noche', 'es'), { id: 'trueno', ratio: 0, auto: true });
assert.strictEqual(sfxCue('Primero un portazo y luego un trueno', 'es').id, 'portazo');

// 4. allowCue: secuencia 0, 5, 19.9, 20, 45 s -> solo pasan 0, 20 y 45
const seqState = {};
const passed = [0, 5, 19.9, 20, 45].filter((at) => allowCue({ auto: true }, at, seqState));
assert.deepStrictEqual(passed, [0, 20, 45]);

// 5. sentenceTimeline: perfiles novela y estudio, ratio 1 limitado a 0.95, título no capítulo en fantasía
const novelaTitle = sentenceTimeline({ heading: 1, chapter: true, cues: [{ id: 'trueno', ratio: 0.5, auto: true }] }, 4, PROFILES.novela, {}, 0);
assert.deepStrictEqual(novelaTitle, [{ type: 'duck', at: 0, value: 1, seconds: 1.5 }]);
const novelaBody = sentenceTimeline({ cues: [{ id: 'trueno', ratio: 0.5, auto: true }], paragraphEnd: true }, 4, PROFILES.novela, {}, 0);
assert.deepStrictEqual(novelaBody.map((e) => e.type), ['duck', 'duck']);

assert.deepStrictEqual(
  sentenceTimeline({ heading: 1, chapter: true, paragraphEnd: true, cues: [{ id: 'trueno', ratio: 0.5, auto: true }] }, 4, PROFILES.estudio, {}),
  []
);

const clampedRatio = sentenceTimeline({ cues: [{ id: 'trueno', ratio: 1 }] }, 10, PROFILES.fantasia, {}, 2);
assert.strictEqual(clampedRatio.find((e) => e.type === 'sfx').at, 11.5);

const nonChapterFantasia = sentenceTimeline({ heading: 2, chapter: false, cues: [] }, 2, PROFILES.fantasia, {}, 5);
assert.deepStrictEqual(nonChapterFantasia, [{ type: 'duck', at: 5, value: 1, seconds: 1.5 }]);

// 6. applyDuck: registra llamadas en orden cronológico y devuelve el último valor
const duckCalls = [];
const fakeParam = {
  cancelScheduledValues: (at) => duckCalls.push(['cancel', at]),
  setValueAtTime: (val, at) => duckCalls.push(['set', val, at]),
  linearRampToValueAtTime: (val, at) => duckCalls.push(['ramp', val, at])
};
const lastDuck = applyDuck(fakeParam, [
  { type: 'sfx', id: 'trueno', at: 1 },
  { type: 'duck', at: 4, value: 1, seconds: 1.5 },
  { type: 'duck', at: 2, value: DUCK_GAIN, seconds: 0.3 }
], 0, 1);
assert.strictEqual(lastDuck, 1);
assert.deepStrictEqual(duckCalls, [
  ['cancel', 0],
  ['set', 1, 0],
  ['set', 1, 2],
  ['ramp', DUCK_GAIN, 2.3],
  ['set', DUCK_GAIN, 4],
  ['ramp', 1, 5.5]
]);

// 7. ExportMixer.timeline: pausa mínima entre bloques y tiempos relativos al bloque
const mixer = new ExportMixer({ music: [] }, 0.2, PROFILES.fantasia, () => null);
const block1 = mixer.timeline([
  { sentence: { cues: [{ id: 'trueno', ratio: 0, auto: true }] }, samples: 10000, pauseS: 0 }
], 1000);
assert.deepStrictEqual(block1.filter((e) => e.type === 'sfx'), [{ type: 'sfx', id: 'trueno', at: 0 }]);
mixer.elapsed += 10;

const block2 = mixer.timeline([
  { sentence: { cues: [{ id: 'campana', ratio: 0, auto: true }] }, samples: 5000, pauseS: 0 },
  { sentence: { cues: [{ id: 'portazo', ratio: 0.6, auto: true }] }, samples: 10000, pauseS: 0 }
], 1000);
assert.deepStrictEqual(block2.filter((e) => e.type === 'sfx'), [{ type: 'sfx', id: 'portazo', at: 11 }]);
assert.deepStrictEqual(block2.filter((e) => e.type === 'duck').map((e) => e.at), [0, 5]);

// Revisión de Neon (1): fin de párrafo (sube en 1,5 s) y la frase siguiente 0,2 s después (baja): la subida se corta
// en el valor alcanzado y no queda una rampa vieja que vuelva a subir el fondo
const crossCalls = [];
const crossParam = {
  cancelScheduledValues: (at) => crossCalls.push(['cancel', at]),
  setValueAtTime: (val, at) => crossCalls.push(['set', +val.toFixed(4), at]),
  linearRampToValueAtTime: (val, at) => crossCalls.push(['ramp', +val.toFixed(4), +at.toFixed(4)])
};
const crossLast = applyDuck(crossParam, [
  { type: 'duck', at: 0, value: DUCK_GAIN, seconds: 0.3 },
  { type: 'duck', at: 3, value: 1, seconds: 1.5 },
  { type: 'duck', at: 3.2, value: DUCK_GAIN, seconds: 0.3 }
], 0, 1);
assert.strictEqual(crossLast, DUCK_GAIN);
const rampEnds = crossCalls.filter((c) => c[0] === 'ramp').map((c) => c[2]);
assert.ok(rampEnds.every((at, i) => i === 0 || at >= rampEnds[i - 1]), `rampas fuera de orden: ${rampEnds}`);
assert.ok(Math.max(...rampEnds) <= 3.5 + 1e-9, 'quedó una rampa que termina después de la última bajada');

// Revisión de Neon (3): cada capítulo exportado empieza limpio
mixer.carry = [{ buffer: {}, offset: 1 }];
mixer.duckValue = DUCK_GAIN;
mixer.resetItem();
assert.deepStrictEqual([mixer.elapsed, mixer.duckValue, mixer.carry.length, Object.keys(mixer.cueState).length], [0, 1, 0, 0]);

// Revisión de Neon (5): vocalis-perfil en cualquier idioma
const { profileFromName } = require(mainPath).internals;
for (const [text, key] of [['fantasía', 'fantasia'], ['Fantasy', 'fantasia'], ['cinematic fantasy', 'fantasia'], ['study', 'estudio'],
  ['Self-help', 'autoayuda'], ['novel', 'novela'], ['ninguno', 'none'], ['none', 'none'], ['zzz', null]]) {
  assert.strictEqual(profileFromName(text), key, `vocalis-perfil: ${text}`);
}

console.log('selfcheck ok');
