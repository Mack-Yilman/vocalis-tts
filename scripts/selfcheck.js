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

console.log('selfcheck ok');
