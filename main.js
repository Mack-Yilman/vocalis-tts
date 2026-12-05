const { Plugin, PluginSettingTab, Setting, Notice, MarkdownView, ItemView, TFile, Menu, Modal, setIcon, getLanguage } = require('obsidian');
const { StateField, StateEffect } = require('@codemirror/state');
const { Decoration, EditorView } = require('@codemirror/view');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5];
const VIEW_TYPE_PLAYER = 'vocalis-player';
const LANGUAGES = { es: 'Español', en: 'English' };

// getLanguage existe desde Obsidian 1.8.7. No usar localStorage.language: es null aunque Obsidian esté en español
const uiLang = (typeof getLanguage === 'function' ? getLanguage() : document.documentElement.lang) || 'en';
const UI_LANG = uiLang.toLowerCase().startsWith('es') ? 'es' : 'en';

const STRINGS = {
  es: {
    // voice
    voiceSharvardFemale: 'Sharvard 👩 (España - Femenina)',
    voiceDaniela: 'Daniela 👩 (Argentina - Femenina High)',
    voiceSharvardMale: 'Sharvard 👨 (España - Masculina)',
    voiceDavefx: 'Davefx 👨 (España - Masculina)',
    voiceLjspeech: 'LJSpeech 👩 (US English - Female)',
    voiceLessac: 'Lessac 👩 (US English - Female)',
    voiceRyan: 'Ryan 👨 (US English - Male)',
    // cmd
    cmdPlayPause: 'Escuchar / Pausar / Reanudar lectura',
    cmdOpenPanel: 'Abrir panel de Vocalis',
    cmdStop: 'Detener lectura y cerrar reproductor',
    cmdNextSentence: 'Frase siguiente',
    cmdPrevSentence: 'Frase anterior',
    cmdRestart: 'Reiniciar nota desde el principio',
    cmdListenFromHere: '🔊 Escuchar desde aquí con Vocalis',
    cmdRibbonTitle: 'Vocalis TTS (Escuchar / Pausar)',
    // notice
    noticeOpenNoteToListen: 'Abre una nota en Obsidian para escucharla.',
    noticeNoActiveNote: 'No hay nota activa para leer.',
    noticeNoReadableText: 'La nota no contiene texto legible para sintetizar.',
    noticeNoVoicesInFolder: '⚠️ No hay voces de {lang} instaladas en la carpeta de modelos.',
    noticeVoiceFallback: '⚠️ La voz elegida no está instalada. Usando {voice}.',
    noticeNoVoicesInstalled: '⚠️ No hay voces de {lang} instaladas.',
    noticeProgressCleared: 'Historial de lectura borrado correctamente.',
    noticePiperFailed: '⚠️ Piper no pudo sintetizar. Revisa la ruta de piper.exe y los modelos en Ajustes.',
    // setup
    setupTitle: 'Falta instalar el motor de voz',
    setupSteps: 'Vocalis lee sin Internet con un motor y voces locales, que se instalan aparte una sola vez. Descarga el instalador, ábrelo con doble clic y elige tu vault y tus voces. Si Windows muestra un aviso, pulsa «Más información» y «Ejecutar de todos modos».',
    setupUnsupported: 'El motor de voz de Vocalis solo está disponible para Windows de 64 bits.',
    setupDownload: 'Descargar instalador',
    setupCheck: 'Volver a comprobar',
    setupStillMissing: 'Todavía no se encuentra el motor o ninguna voz.',
    settingsEngineName: 'Motor de voz',
    settingsEngineReady: 'Instalado y listo.',
    settingsEngineUpdate: 'Hay una actualización del motor o las voces. Vuelve a ejecutar el instalador: conserva tus ajustes y solo cambia lo necesario.',
    // panel
    panelStatusReady: 'Listo (Offline)',
    panelStatusPaused: 'Pausado',
    panelStatusSentence: 'Frase {current}/{total} ({speed}x)',
    panelStopBtn: 'Detener lectura (Alt + D)',
    panelSeekTooltip: 'Haz clic en cualquier punto para saltar a esa frase',
    panelRestartBtn: 'Reiniciar esta nota desde el principio',
    panelPrevBtn: 'Frase anterior (Alt + Flecha Izquierda)',
    panelPlayPauseBtn: 'Play / Pausa (Alt + E)',
    panelNextBtn: 'Frase siguiente (Alt + Flecha Derecha)',
    panelVoiceChip: 'Cambiar la voz del lector',
    panelSpeedChip: 'Cambiar velocidad (hasta 2.5x al instante)',
    panelContinueListening: 'Continuar escuchando',
    panelNoActiveReading: 'Sin lectura activa',
    panelProgressSubtitle: 'Frase {current} de {total} · {percent} %',
    panelOpenNoteSubtitle: 'Abre una nota y pulsa play',
    panelNoVoice: 'Sin voz ({lang})',
    panelNoPendingNotes: 'No hay notas a medias.',
    panelContinueItemTitle: '{path}\nClic para abrir y reanudar',
    panelRemoveProgress: 'Borrar dónde ibas (la nota no se toca)',
    // settings
    settingsTitle: 'Vocalis TTS (Offline, Teleprompter y Memoria)',
    settingsLangName: 'Idioma de lectura',
    settingsLangDesc: 'Idioma por defecto de las notas. Una nota puede indicar otro con `lang: en` o `lang: es` en su frontmatter.',
    settingsVoiceName: 'Voz neuronal ({lang})',
    settingsVoiceDesc: 'Locutor para las notas en este idioma. Las voces no instaladas aparecen marcadas.',
    settingsVoiceNotInstalled: '{name} — no instalada',
    settingsSpeedName: 'Velocidad de reproducción',
    settingsSpeedDesc: 'Velocidad de habla con preservación de tono natural (0.75x a 2.5x)',
    settingsPiperExeName: 'Ruta a piper.exe',
    settingsPiperExeDesc: 'Ruta absoluta al ejecutable de Piper (se detecta automáticamente si está vacío)',
    settingsPiperExePlaceholder: 'C:\\ruta\\a\\piper.exe',
    settingsModelsDirName: 'Carpeta de modelos neuronales',
    settingsModelsDirDesc: 'Directorio con los archivos .onnx y .json de los modelos',
    settingsModelsDirPlaceholder: 'C:\\ruta\\a\\modelos',
    settingsSentencePauseName: 'Pausa entre frases',
    settingsSentencePauseDesc: 'Milisegundos de silencio entre frases del mismo párrafo (recomendado: 50).',
    settingsParagraphPauseName: 'Pausa entre párrafos',
    settingsParagraphPauseDesc: 'Milisegundos de silencio al cambiar de párrafo (recomendado: 200).',
    settingsClearHistoryName: 'Limpiar memoria de lectura',
    settingsClearHistoryDesc: 'Elimina el historial de posiciones de lectura guardadas de todas las notas',
    settingsClearHistoryBtn: 'Limpiar historial',
    settingsCreditsTitle: 'Reconocimientos y Créditos',
    settingsCreditsDesc: 'Vocalis TTS integra y da crédito a las siguientes tecnologías y datasets de código abierto:',
    settingsCreditsPiper: 'Rhasspy Piper TTS: Motor neuronal creado por Michael Hansen (Licencia MIT/Apache 2.0).',
    settingsCreditsEspeak: 'eSpeak-NG: Motor fonetizador de código abierto.',
    settingsCreditsDatasets: 'Datasets Neuronales: Sharvard (ES), Davefx (ES), Daniela (AR), LJSpeech (US), Lessac (US) y Ryan (US) alojados en Piper Voices.',
    // fondo sonoro y exportación (1.6.0)
    cmdExportCancel: 'Cancelar la exportación de audio',
    cmdExportChapters: 'Elegir capítulos para exportar a audio…',
    cmdExportCurrent: 'Exportar el capítulo actual a audio',
    cmdExportNote: 'Exportar la nota completa a audio',
    exportBusy: 'Ya hay una exportación en curso.',
    exportCancelled: 'Exportación cancelada; no quedaron archivos a medias.',
    exportDone: 'Exportación lista: {count} archivos guardados.',
    exportFailed: 'Error al exportar: {error}',
    exportModalCancel: 'Cancelar',
    exportModalNoChapters: 'Esta nota no tiene títulos; se exportará completa.',
    exportModalNoScene: 'Esta nota no tiene ningún fondo elegido.',
    exportModalSelectAll: 'Marcar todos',
    exportModalSelectNone: 'Desmarcar todos',
    exportModalSentences: '{count} frases',
    exportModalSubmit: 'Exportar',
    exportModalTitle: 'Exportar audio — {note}',
    exportModalWholeNote: 'Nota completa (un solo archivo)',
    exportModalWithScene: 'Incluir fondo: {scene}',
    exportNoChapter: 'La nota no tiene títulos: se exporta completa.',
    exportOpenFolder: 'Abrir carpeta',
    exportProgress: 'Exportando {current}/{total} · {percent} %',
    menuExportAudio: 'Exportar audio con Vocalis…',
    panelExportChip: 'Exportar capítulos o la nota a audio',
    panelExportText: 'Exportar',
    panelSceneChip: 'Fondo sonoro: elegir escena y volumen',
    chipVoiceLabel: 'Voz',
    chipSpeedLabel: 'Velocidad',
    chipSceneLabel: 'Fondo',
    chipExportLabel: 'Exportar',
    chipExportValue: 'Elegir capítulos',
    sceneChipValue: '{profile} · {scene}',
    profileNone: 'Sin perfil',
    profileEstudio: 'Estudio',
    profileAutoayuda: 'Autoayuda',
    profileNovela: 'Novela',
    profileFantasia: 'Fantasía cinemática',
    sceneMenuProfiles: 'Perfiles de lectura',
    sceneMenuScenes: 'Escenas',
    sceneFromProfile: 'La del perfil',
    settingsProfileName: 'Perfil por defecto',
    settingsProfileDesc: 'Perfil que se usa si la nota o su carpeta no tienen otro. Puedes fijarlo en una nota con vocalis-perfil: fantasía en el frontmatter.',
    settingsProfileKeep: 'Usar el perfil por defecto',
    settingsSfxHint: 'Los efectos automáticos solo suenan con el perfil de fantasía. Puedes forzar uno con %%sfx: trueno%% en la nota o apagarlos todos con %%sfx: no%%.',
    settingsPackOutdated: 'Tu paquete de sonidos es anterior y no incluye efectos. Vuelve a ejecutar el instalador para actualizarlo; mientras tanto, los perfiles funcionan igual pero sin efectos.',
    noticeSfxMissing: 'El efecto «{id}» no está en tu paquete de sonidos.',
    sceneGetPack: 'Instalar sonidos de fondo…',
    sceneOff: 'Apagado',
    sceneVolumeItem: 'Volumen del fondo: {percent} %',
    settingsExportDirDesc: 'Se guarda fuera del vault para no llenarlo ni sincronizar archivos grandes (~2,6 MB por minuto de voz). Si la dejas vacía, se usa Documentos\\Vocalis.',
    settingsExportDirName: 'Carpeta de destino',
    settingsExportProfileAuto: 'Automático',
    settingsExportProfileDesc: 'En automático, este equipo usa {count} proceso(s) de Piper con prioridad baja para no cortar la lectura.',
    settingsExportProfileEco: 'Ahorro (1 proceso)',
    settingsExportProfileMax: 'Máximo (2 procesos)',
    settingsExportProfileName: 'Rendimiento de exportación',
    settingsExportSceneDesc: 'Activa el fondo sonoro al exportar si la nota tiene uno. Con fondo, el archivo pesa unas 4 veces más (44,1 kHz estéreo).',
    settingsExportSceneName: 'Incluir fondo por defecto',
    settingsExportTitle: 'Exportar audio',
    settingsSceneCreditsBtn: 'Créditos de los sonidos',
    settingsSceneDefaultDesc: 'Fondo que suena si la nota o su carpeta no tienen otra escena asignada.',
    settingsSceneDefaultName: 'Escena por defecto',
    settingsSceneFolderDesc: 'Carpeta del vault con tus propios archivos (ogg, mp3, wav, m4a, flac). Cada archivo aparece como una escena.',
    settingsSceneFolderName: 'Carpeta con tus sonidos',
    settingsSceneFrontmatterHint: 'También puedes escribir `vocalis-fondo: lluvia` en el frontmatter de una nota (nombre de la escena o «apagado»). Lo que elijas en el panel para esa nota tiene prioridad.',
    settingsSceneMixerAdd: 'Crear escena',
    settingsSceneMixerAmbience: 'Ambiente',
    settingsSceneMixerAmbienceGain: 'Volumen del ambiente',
    settingsSceneMixerDesc: 'Crea tus propias escenas combinando un ambiente y una música.',
    settingsSceneMixerMusic: 'Música',
    settingsSceneMixerMusicGain: 'Volumen de la música',
    settingsSceneMixerName: 'Escenas propias',
    settingsSceneMixerNamePlaceholder: 'Nombre de la escena',
    settingsSceneMixerNone: 'Ninguno',
    settingsSceneMixerRemove: 'Borrar escena',
    settingsScenePackMissing: 'Los sonidos de fondo no están instalados. Puedes añadirlos con el mismo instalador (opcional).',
    settingsScenePackReady: 'Sonidos de fondo instalados ({version}).',
    settingsSceneRuleAdd: 'Agregar regla',
    settingsSceneRuleFolderPlaceholder: 'Libros/Fantasía',
    settingsSceneRuleRemove: 'Quitar regla',
    settingsSceneRulesDesc: 'Asigna un fondo automático a todas las notas dentro de una carpeta.',
    settingsSceneRulesName: 'Escena por carpeta',
    settingsSceneTitle: 'Fondo sonoro',
    settingsSceneVolumeDesc: 'Nivel del fondo sonoro frente a la voz del lector.',
    settingsSceneVolumeName: 'Volumen del fondo'
  },
  en: {
    // voice
    voiceSharvardFemale: 'Sharvard 👩 (Spain - Female)',
    voiceDaniela: 'Daniela 👩 (Argentina - Female High)',
    voiceSharvardMale: 'Sharvard 👨 (Spain - Male)',
    voiceDavefx: 'Davefx 👨 (Spain - Male)',
    voiceLjspeech: 'LJSpeech 👩 (US English - Female)',
    voiceLessac: 'Lessac 👩 (US English - Female)',
    voiceRyan: 'Ryan 👨 (US English - Male)',
    // cmd
    cmdPlayPause: 'Listen / Pause / Resume reading',
    cmdOpenPanel: 'Open Vocalis panel',
    cmdStop: 'Stop reading and close player',
    cmdNextSentence: 'Next sentence',
    cmdPrevSentence: 'Previous sentence',
    cmdRestart: 'Restart note from the beginning',
    cmdListenFromHere: '🔊 Listen from here with Vocalis',
    cmdRibbonTitle: 'Vocalis TTS (Listen / Pause)',
    // notice
    noticeOpenNoteToListen: 'Open a note in Obsidian to listen to it.',
    noticeNoActiveNote: 'No active note to read.',
    noticeNoReadableText: 'The note contains no readable text to synthesize.',
    noticeNoVoicesInFolder: '⚠️ No {lang} voices installed in the models folder.',
    noticeVoiceFallback: '⚠️ Selected voice is not installed. Using {voice}.',
    noticeNoVoicesInstalled: '⚠️ No {lang} voices installed.',
    noticeProgressCleared: 'Reading history cleared successfully.',
    noticePiperFailed: '⚠️ Piper could not synthesize. Check the piper.exe path and the models in Settings.',
    // setup
    setupTitle: 'The voice engine is not installed yet',
    setupSteps: 'Vocalis reads offline with a local engine and voices, installed separately once. Download the installer, double-click it and choose your vault and voices. If Windows shows a warning, click "More info" and "Run anyway".',
    setupUnsupported: 'The Vocalis voice engine is only available for 64-bit Windows.',
    setupDownload: 'Download installer',
    setupCheck: 'Check again',
    setupStillMissing: 'The engine or a voice still cannot be found.',
    settingsEngineName: 'Voice engine',
    settingsEngineReady: 'Installed and ready.',
    settingsEngineUpdate: 'An engine or voice update is available. Run the installer again: it keeps your settings and only changes what is needed.',
    // panel
    panelStatusReady: 'Ready (Offline)',
    panelStatusPaused: 'Paused',
    panelStatusSentence: 'Sentence {current}/{total} ({speed}x)',
    panelStopBtn: 'Stop reading (Alt + D)',
    panelSeekTooltip: 'Click anywhere to jump to that sentence',
    panelRestartBtn: 'Reset this note',
    panelPrevBtn: 'Previous sentence (Alt + Left Arrow)',
    panelPlayPauseBtn: 'Play / Pause (Alt + E)',
    panelNextBtn: 'Next sentence (Alt + Right Arrow)',
    panelVoiceChip: 'Change reader voice',
    panelSpeedChip: 'Change speed (up to 2.5x instantly)',
    panelContinueListening: 'Continue listening',
    panelNoActiveReading: 'No active reading',
    panelProgressSubtitle: 'Sentence {current} of {total} · {percent}%',
    panelOpenNoteSubtitle: 'Open a note and press play',
    panelNoVoice: 'No voice ({lang})',
    panelNoPendingNotes: 'No notes in progress.',
    panelContinueItemTitle: '{path}\nClick to open and resume',
    panelRemoveProgress: 'Forget progress (note remains untouched)',
    // settings
    settingsTitle: 'Vocalis TTS (Offline, Teleprompter & Memory)',
    settingsLangName: 'Reading language',
    settingsLangDesc: 'Default language for notes. A note can specify another with `lang: en` or `lang: es` in its frontmatter.',
    settingsVoiceName: 'Neural voice ({lang})',
    settingsVoiceDesc: 'Speaker for notes in this language. Uninstalled voices appear marked.',
    settingsVoiceNotInstalled: '{name} — not installed',
    settingsSpeedName: 'Playback speed',
    settingsSpeedDesc: 'Speech speed with pitch preservation (0.75x to 2.5x)',
    settingsPiperExeName: 'Path to piper.exe',
    settingsPiperExeDesc: 'Absolute path to Piper executable (auto-detected if empty)',
    settingsPiperExePlaceholder: 'C:\\path\\to\\piper.exe',
    settingsModelsDirName: 'Neural models folder',
    settingsModelsDirDesc: 'Directory containing model .onnx and .json files',
    settingsModelsDirPlaceholder: 'C:\\path\\to\\models',
    settingsSentencePauseName: 'Pause between sentences',
    settingsSentencePauseDesc: 'Milliseconds of silence between sentences in a paragraph (recommended: 50).',
    settingsParagraphPauseName: 'Pause between paragraphs',
    settingsParagraphPauseDesc: 'Milliseconds of silence when the paragraph changes (recommended: 200).',
    settingsClearHistoryName: 'Clear reading memory',
    settingsClearHistoryDesc: 'Clears saved reading positions history for all notes',
    settingsClearHistoryBtn: 'Clear history',
    settingsCreditsTitle: 'Acknowledgments and Credits',
    settingsCreditsDesc: 'Vocalis TTS integrates and gives credit to the following open source technologies and datasets:',
    settingsCreditsPiper: 'Rhasspy Piper TTS: Neural engine created by Michael Hansen (MIT/Apache 2.0 License).',
    settingsCreditsEspeak: 'eSpeak-NG: Open-source phonemizer engine.',
    settingsCreditsDatasets: 'Neural Datasets: Sharvard (ES), Davefx (ES), Daniela (AR), LJSpeech (US), Lessac (US) and Ryan (US) hosted on Piper Voices.',
    // fondo sonoro y exportación (1.6.0)
    cmdExportCancel: 'Cancel audio export',
    cmdExportChapters: 'Choose chapters to export to audio…',
    cmdExportCurrent: 'Export current chapter to audio',
    cmdExportNote: 'Export full note to audio',
    exportBusy: 'An export is already in progress.',
    exportCancelled: 'Export cancelled; no partial files were left behind.',
    exportDone: 'Export complete: {count} files ready.',
    exportFailed: 'Export failed: {error}',
    exportModalCancel: 'Cancel',
    exportModalNoChapters: 'This note has no headings; the full note will be exported.',
    exportModalNoScene: 'This note has no background scene selected.',
    exportModalSelectAll: 'Select all',
    exportModalSelectNone: 'Deselect all',
    exportModalSentences: '{count} sentences',
    exportModalSubmit: 'Export',
    exportModalTitle: 'Export audio — {note}',
    exportModalWholeNote: 'Full note (single file)',
    exportModalWithScene: 'Include background: {scene}',
    exportNoChapter: 'The note has no headings: exporting the full note.',
    exportOpenFolder: 'Open folder',
    exportProgress: 'Exporting {current}/{total} · {percent}%',
    menuExportAudio: 'Export audio with Vocalis…',
    panelExportChip: 'Export chapters or note to audio',
    panelExportText: 'Export',
    panelSceneChip: 'Background sound: choose scene and volume',
    chipVoiceLabel: 'Voice',
    chipSpeedLabel: 'Speed',
    chipSceneLabel: 'Background',
    chipExportLabel: 'Export',
    chipExportValue: 'Choose chapters',
    sceneChipValue: '{profile} · {scene}',
    profileNone: 'No profile',
    profileEstudio: 'Study',
    profileAutoayuda: 'Self-help',
    profileNovela: 'Novel',
    profileFantasia: 'Cinematic fantasy',
    sceneMenuProfiles: 'Reading profiles',
    sceneMenuScenes: 'Scenes',
    sceneFromProfile: 'From profile',
    settingsProfileName: 'Default profile',
    settingsProfileDesc: 'Profile used when a note or its folder has none set. You can set it per note with vocalis-perfil: fantasía in the frontmatter.',
    settingsProfileKeep: 'Use default profile',
    settingsSfxHint: 'Automatic sound effects only play with the Fantasy profile. You can force one with %%sfx: trueno%% in the note or turn them all off with %%sfx: no%%.',
    settingsPackOutdated: 'Your sound pack is outdated and has no sound effects. Run the installer again to update it; profiles still work normally without effects.',
    noticeSfxMissing: 'The effect "{id}" is not in your sound pack.',
    sceneGetPack: 'Install background sounds…',
    sceneOff: 'Off',
    sceneVolumeItem: 'Background volume: {percent}%',
    settingsExportDirDesc: 'Saved outside the vault to avoid filling it or syncing large files (~2.6 MB per minute of speech). If empty, Documents\\Vocalis is used.',
    settingsExportDirName: 'Output folder',
    settingsExportProfileAuto: 'Automatic',
    settingsExportProfileDesc: 'On automatic, this device uses {count} Piper process(es) at low priority so playback stays smooth.',
    settingsExportProfileEco: 'Power saver (1 process)',
    settingsExportProfileMax: 'Maximum (2 processes)',
    settingsExportProfileName: 'Export performance',
    settingsExportSceneDesc: 'Includes the background sound when exporting if the note has one. With background, the file is about 4 times larger (44.1 kHz stereo).',
    settingsExportSceneName: 'Include background by default',
    settingsExportTitle: 'Export audio',
    settingsSceneCreditsBtn: 'Sound credits',
    settingsSceneDefaultDesc: 'Background used when the note or its folder has no other scene assigned.',
    settingsSceneDefaultName: 'Default scene',
    settingsSceneFolderDesc: 'Vault folder with your own audio files (ogg, mp3, wav, m4a, flac). Each file appears as a scene.',
    settingsSceneFolderName: 'Folder with your sounds',
    settingsSceneFrontmatterHint: 'You can also add `vocalis-fondo: rain` to a note\'s frontmatter (scene name or "off"). Whatever you choose in the panel for that note takes priority.',
    settingsSceneMixerAdd: 'Create scene',
    settingsSceneMixerAmbience: 'Ambience',
    settingsSceneMixerAmbienceGain: 'Ambience volume',
    settingsSceneMixerDesc: 'Create your own scenes by combining an ambience and a music track.',
    settingsSceneMixerMusic: 'Music',
    settingsSceneMixerMusicGain: 'Music volume',
    settingsSceneMixerName: 'Custom scenes',
    settingsSceneMixerNamePlaceholder: 'Scene name',
    settingsSceneMixerNone: 'None',
    settingsSceneMixerRemove: 'Delete scene',
    settingsScenePackMissing: 'Background sounds are not installed. You can add them with the same installer (optional).',
    settingsScenePackReady: 'Background sounds installed ({version}).',
    settingsSceneRuleAdd: 'Add rule',
    settingsSceneRuleFolderPlaceholder: 'Books/Fantasy',
    settingsSceneRuleRemove: 'Remove rule',
    settingsSceneRulesDesc: 'Assign a background automatically to all notes inside a folder.',
    settingsSceneRulesName: 'Scene by folder',
    settingsSceneTitle: 'Background sound',
    settingsSceneVolumeDesc: 'Volume of the background sound relative to the reader\'s voice.',
    settingsSceneVolumeName: 'Background volume'
  }
};

// t('clave', { n: 1 }) reemplaza {n} en el texto
function t(key, vars = {}) {
  const text = STRINGS[UI_LANG][key] ?? STRINGS.es[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

// Femeninas primero en cada idioma: la primera instalada sirve de respaldo.
// speaker solo en modelos con varios locutores: speaker_id en uno de un locutor hace caer a Piper (0xC0000409)
const VOICE_DEFINITIONS = {
  'sharvard-female': {
    nameKey: 'voiceSharvardFemale',
    modelFile: 'es_ES-sharvard-medium.onnx',
    speaker: 1,
    lang: 'es',
    badge: '👩 Sharvard (ES)'
  },
  'daniela': {
    nameKey: 'voiceDaniela',
    modelFile: 'es_AR-daniela-high.onnx',
    lang: 'es',
    badge: '👩 Daniela (AR)'
  },
  'sharvard-male': {
    nameKey: 'voiceSharvardMale',
    modelFile: 'es_ES-sharvard-medium.onnx',
    speaker: 0,
    lang: 'es',
    badge: '👨 Sharvard (ES)'
  },
  'davefx': {
    nameKey: 'voiceDavefx',
    modelFile: 'es_ES-davefx-medium.onnx',
    lang: 'es',
    badge: '👨 Davefx (ES)'
  },
  'ljspeech': {
    nameKey: 'voiceLjspeech',
    modelFile: 'en_US-ljspeech-medium.onnx',
    lang: 'en',
    badge: '👩 LJSpeech (US)'
  },
  'lessac': {
    nameKey: 'voiceLessac',
    modelFile: 'en_US-lessac-medium.onnx',
    lang: 'en',
    badge: '👩 Lessac (US)'
  },
  'ryan': {
    nameKey: 'voiceRyan',
    modelFile: 'en_US-ryan-medium.onnx',
    lang: 'en',
    badge: '👨 Ryan (US)'
  }
};

const DEFAULT_SETTINGS = {
  piperExe: '',
  modelsDir: '',
  language: UI_LANG,
  voiceByLang: { es: 'sharvard-female', en: 'ljspeech' },
  playbackSpeed: 1.0,
  sentencePauseMs: 50,
  paragraphPauseMs: 200,
  progress: {}, // { [filePath]: { index, total, percent, timestamp, snippet } }
  // Fondo sonoro. Claves de escena: 'off', 'pack:<id>', 'custom:<id>', 'user:<ruta en el vault>'
  sceneDefault: 'off',
  sceneVolume: 0.2,
  sceneByNote: {}, // { [filePath]: clave } elegido en el panel; sigue a la nota como progress
  profileDefault: 'none', // Perfil de lectura: none | estudio | autoayuda | novela | fantasia
  profileByNote: {}, // { [filePath]: perfil } elegido en el panel
  folderScenes: [], // [{ folder, scene }]
  customScenes: [], // [{ id, name, ambience: 'pack:<id>' | null, music: 'pack:<id>' | 'user:<ruta>' | null, ambienceGain, musicGain }]
  userSoundsFolder: 'Vocalis/Ambientes',
  // Exportación
  exportDir: '', // vacío: Documentos\Vocalis
  exportProfile: 'auto', // auto | eco | max
  exportWithScene: false
};
const SCENE_VOLUMES = [0.1, 0.2, 0.3, 0.4];

// Enlace que se abre en el navegador solo si el usuario lo pulsa: el plugin no descarga nada (norma del directorio de Obsidian)
// Versión de motor y voces del instalador: igual que $bundle en vocalis-setup.cmd (npm test lo comprueba)
const ENGINE_BUNDLE = 'engine-2023.11.14-2+voices-b4e358ff';
const SETUP_URL = 'https://github.com/Mack-Yilman/vocalis-tts/releases/latest/download/vocalis-setup.cmd';
const LOOKAHEAD = 3; // Frases sintetizadas por adelantado
const HIGHLIGHT_NAME = 'vocalis';
const WATCH_INTERVAL_MS = 500;
const RETRY_MS = 150;
const RETRY_MAX = 14;
const MAX_SYNTH_FAILURES = 3;
const ALNUM = /[\p{L}\p{N}]/u;

// Resaltado del modo edición: decoración de CM6, no toca cursor ni selección y sigue las ediciones
const setEditHighlight = StateEffect.define();
const editHighlightMark = Decoration.mark({ class: 'vocalis-teleprompter-selection' });
const editHighlightField = StateField.define({
  create: () => Decoration.none,
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setEditHighlight)) {
        next = effect.value ? Decoration.set([editHighlightMark.range(effect.value.from, effect.value.to)]) : Decoration.none;
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field)
});

function alnumIndex(text) {
  let out = '';
  const map = [];
  for (let i = 0; i < text.length; i++) {
    if (ALNUM.test(text[i])) {
      out += text[i].toLowerCase()[0];
      map.push(i);
    }
  }
  return { out, map };
}

// Ubica needle en haystack comparando solo letras y números: markdown, comas y signos no cuentan.
// Devuelve [inicio, fin) en haystack. Si el medio difiere (p. ej. una nota al pie), usa el principio y el final.
function matchAlnum(haystack, needle) {
  const hay = alnumIndex(haystack);
  const target = alnumIndex(needle).out;
  if (!target) return null;
  let start = hay.out.indexOf(target);
  let end = start + target.length - 1;
  if (start < 0) {
    if (target.length <= 30) return null;
    start = hay.out.indexOf(target.slice(0, 30));
    if (start < 0) return null;
    const tail = hay.out.indexOf(target.slice(-20), start);
    end = tail >= 0 ? tail + 19 : start + 29;
  }
  // Incluye el signo final de la frase
  let stop = hay.map[end] + 1;
  while (stop < haystack.length && !/\s/.test(haystack[stop]) && !ALNUM.test(haystack[stop])) stop++;
  return [hay.map[start], stop];
}

// Quita el silencio inicial y final de un WAV PCM de 16 bits y deja pauseMs al final
function trimWav(buf, pauseMs = 0, threshold = 300, marginMs = 10) {
  const dataPos = buf.indexOf('data', 12);
  if (dataPos < 0 || buf.readUInt16LE(34) !== 16) return buf;
  const start = dataPos + 8;
  const rate = buf.readUInt32LE(24);
  const samples = Math.floor(Math.min(buf.readUInt32LE(dataPos + 4), buf.length - start) / 2);
  let first = 0;
  while (first < samples && Math.abs(buf.readInt16LE(start + first * 2)) < threshold) first++;
  if (first === samples) return buf;
  let last = samples - 1;
  while (last > first && Math.abs(buf.readInt16LE(start + last * 2)) < threshold) last--;
  const margin = Math.round((rate * marginMs) / 1000);
  const from = Math.max(0, first - margin);
  const to = Math.min(samples, last + 1 + margin);
  const kept = to - from + Math.round((rate * pauseMs) / 1000);
  const out = Buffer.alloc(start + kept * 2);
  buf.copy(out, 0, 0, start);
  buf.copy(out, start, start + from * 2, start + to * 2);
  out.writeUInt32LE(out.length - 8, 4);
  out.writeUInt32LE(kept * 2, dataPos + 4);
  return out;
}

// Piper avisa por stdout ANTES de cerrar el archivo: se espera a que su tamaño coincida con la cabecera
async function readCompleteWav(file, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const buf = await fs.promises.readFile(file);
      if (buf.length >= 44 && buf.readUInt32LE(4) + 8 === buf.length) return buf;
    } catch (e) {}
    if (Date.now() > deadline) throw new Error('WAV incompleto: ' + file);
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

function removeTemp(file) {
  fs.promises.unlink(file).catch(() => {
    // Windows puede tener el archivo abierto un instante más
    setTimeout(() => fs.promises.unlink(file).catch(() => {}), 500);
  });
}

// --- EXPORTACIÓN: funciones puras (npm test las prueba) ---

// Nombre de archivo válido en Windows: sin \ / : * ? " < > | ni controles, sin punto o espacio final, sin partir emojis
function sanitizeFileName(name, maxLength = 80) {
  const clean = String(name || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  const cut = Array.from(clean).slice(0, maxLength).join('').trim().replace(/[. ]+$/, '');
  // CON, NUL, COM1… son dispositivos en Windows, también con extensión: una nota con ese nombre no podría exportarse
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(cut)) return '_' + cut;
  return cut || 'audio';
}

// Cabecera WAV PCM de 16 bits; se escribe al empezar con dataBytes = 0 y se corrige al terminar
function wavHeader(dataBytes, rate, channels) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataBytes, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * channels * 2, 28);
  header.writeUInt16LE(channels * 2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataBytes, 40);
  return header;
}

// Muestras PCM y frecuencia de un WAV de Piper (mono, 16 bits)
function wavPcm(buf) {
  const dataPos = buf.indexOf('data', 12);
  if (dataPos < 0) return null;
  const start = dataPos + 8;
  const size = Math.min(buf.readUInt32LE(dataPos + 4), buf.length - start);
  return { rate: buf.readUInt32LE(24), data: buf.subarray(start, start + size) };
}

// Capítulos de una nota: cada título abarca sus frases hasta el siguiente título de igual o mayor nivel.
// headings: [{ heading, level, line }] (metadataCache); sentences: parseSentences. Devuelve [{ title, level, start, end }] con [start, end)
function chapterRanges(headings, sentences) {
  const sorted = (headings || []).slice().sort((a, b) => a.line - b.line);
  const firstAtOrAfter = (line) => {
    const i = sentences.findIndex((s) => s.from.line >= line);
    return i < 0 ? sentences.length : i;
  };
  const chapters = [];
  sorted.forEach((h, i) => {
    const next = sorted.slice(i + 1).find((o) => o.level <= h.level);
    const start = firstAtOrAfter(h.line);
    const end = next ? firstAtOrAfter(next.line) : sentences.length;
    if (end > start) chapters.push({ title: h.heading, level: h.level, start, end });
  });
  return chapters;
}

// Nivel de los capítulos: el más alto que se repite (en un libro con «# Título» y varios «## Capítulo», el 2)
function chapterLevel(chapters) {
  const counts = {};
  for (const c of chapters) counts[c.level] = (counts[c.level] || 0) + 1;
  const levels = Object.keys(counts).map(Number).sort((a, b) => a - b);
  return levels.find((l) => counts[l] > 1) || levels[0];
}

// Índice (en chapters) del capítulo que contiene la frase, o -1 si está antes del primer título
function currentChapterIndex(chapters, sentenceIndex) {
  const level = chapterLevel(chapters);
  return chapters.findIndex((c) => c.level === level && sentenceIndex >= c.start && sentenceIndex < c.end);
}

function uniquePath(file) {
  if (!fs.existsSync(file)) return file;
  const ext = path.extname(file);
  const base = file.slice(0, -ext.length);
  for (let n = 2; ; n++) {
    const candidate = `${base} (${n})${ext}`;
    if (!fs.existsSync(candidate)) return candidate;
  }
}

function normalizeName(text) {
  return String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

// Procesos de Piper para exportar: 1 en equipos modestos (la lectura va primero), 2 con 8+ núcleos y 16+ GB
function exportWorkerCount(profile, cpus = os.cpus().length, totalMem = os.totalmem()) {
  if (profile === 'eco') return 1;
  if (profile === 'max') return 2;
  return cpus >= 8 && totalMem >= 16 * 1024 ** 3 ? 2 : 1;
}

function defaultExportDir() {
  const home = os.homedir();
  const oneDrive = path.join(home, 'OneDrive', 'Documents');
  const docs = path.join(home, 'Documents');
  return path.join(!fs.existsSync(docs) && fs.existsSync(oneDrive) ? oneDrive : docs, 'Vocalis');
}

// --- MODO CINEMÁTICO ---
// Perfiles por tipo de lectura: el perfil fija volúmenes, efectos, realce y ducking; la escena pone los sonidos.
// scene: la que suena si la nota no tiene una propia; music: multiplica la música de la escena (0 = sin música)
const PROFILES = {
  estudio: { scene: 'pack:lluvia', volume: 0.15, music: 0, sfx: false, stinger: false, duck: false },
  autoayuda: { scene: 'pack:calma', volume: 0.11, music: 1, sfx: false, stinger: false, duck: false },
  novela: { scene: 'pack:hoguera', volume: 0.2, music: 0.5, sfx: false, stinger: false, duck: true },
  fantasia: { scene: 'pack:batalla', volume: 0.25, music: 0.6, sfx: true, stinger: true, duck: true }
};
// Sin perfil: como la 1.6.0, más las marcas %%sfx%% que el usuario escribió a mano
const NO_PROFILE = { scene: null, volume: null, music: 1, sfx: false, stinger: false, duck: false };
const PROFILE_KEYS = ['none', 'estudio', 'autoayuda', 'novela', 'fantasia'];
const PROFILE_NAMES = { none: 'profileNone', estudio: 'profileEstudio', autoayuda: 'profileAutoayuda', novela: 'profileNovela', fantasia: 'profileFantasia' };
const profileName = (key) => t(PROFILE_NAMES[key] || 'profileNone');

// Frontmatter vocalis-perfil: la clave, el nombre en español o en inglés, o una palabra del nombre
// («fantasía», «fantasy», «Cinematic fantasy», «estudio», «study»…), sin importar el idioma de Obsidian
function profileFromName(text) {
  const wanted = normalizeName(text);
  if (['ninguno', 'none', 'off', 'apagado', 'no'].includes(wanted)) return 'none';
  return PROFILE_KEYS.find((k) => k !== 'none' && (k === wanted || ['es', 'en'].some((lang) => {
    const name = normalizeName(STRINGS[lang][PROFILE_NAMES[k]]);
    return name === wanted || name.split(/\s+/).includes(wanted);
  }))) || null;
}
const DUCK_GAIN = 0.5; // −6 dB mientras habla la voz
const DUCK_DOWN_S = 0.3;
const DUCK_UP_S = 1.5;
const SFX_COOLDOWN_S = 20; // Entre efectos automáticos; las marcas no esperan
const STINGER_BOOST = 1.58; // +4 dB de música en el realce de capítulo
const STINGER_HOLD_S = 6;

// Diccionario de efectos automáticos (criterio moderado: acciones claras). Cada entrada es un fragmento de regex
// sin límites de palabra (los pone sfxCue). Las trampas («tormenta de ideas») se excluyen con lookahead.
const SFX_WORDS = {
  'aleteo': {
    es: ['alete(?:o|os|ó|aba|aron|ando)', 'batir\\s+de\\s+alas', '(?:bati(?:ó|eron)|agit(?:ó|aron))\\s+(?:las|sus)\\s+alas'],
    en: ['flapp(?:ed|ing)\\s+(?:of\\s+)?wings?', 'wings?\\s+(?:flapp(?:ed|ing)|flutter(?:ed|ing)|beat(?:ing)?)', 'flutter(?:s|ed|ing)?\\s+of\\s+wings', 'beat(?:ing)?\\s+of\\s+(?:heavy\\s+)?wings']
  },
  'aullido': {
    es: ['aullid(?:o|os)(?!\\s+de(?:l)?\\s+(?:viento|dolor))', 'aull(?:ó|aron|aba|aban|ando)(?!\\s+el\\s+viento)', '(?:lobo|lobos|perro|coyote|bestia)\\s+aull(?:ó|aba|aron|aban)'],
    en: ['howl(?:s|ed|ing)?(?!\\s+(?:of\\s+(?:the\\s+)?wind|with\\s+laughter|in\\s+pain))', '(?:wolf|wolves|hound|coyote)\\s+howl(?:ed|ing)?']
  },
  'cadenas': {
    es: ['cadenas?\\s+(?:arrastr(?:aban|aron)|tintine(?:aban|aron)|son(?:aban|aron)|entrechoc(?:aban|aron)|cruj(?:ían|ieron))', '(?:arrastr(?:ó|aba|aron)|sacudi(?:ó|eron))\\s+(?:las|sus)\\s+cadenas', 'tintineo\\s+de\\s+(?:cadenas|grilletes)', 'grilletes?\\s+(?:son(?:aron|aban)|chirri(?:aron|aban))'],
    en: ['chains?\\s+(?:rattl(?:ed|ing)|clank(?:ed|ing)|clink(?:ed|ing)|dragged)', 'rattl(?:e|ed|ing)\\s+of\\s+chains', 'clank(?:ing)?\\s+of\\s+(?:chains|shackles|irons)', 'shackles?\\s+(?:rattl(?:ed|ing)|clanked)']
  },
  'campana': {
    es: ['(?:ta[nñ](?:ió|ía|eron)|son(?:ó|aba|aron)|repic(?:ó|aba|aron)|dobl(?:ó|aba|aron))\\s+(?:la|las)\\s+campanas?', '(?:la|las)\\s+campanas?\\s+(?:ta[nñ](?:ía|eron|ió)|son(?:ó|aba|aron)|repic(?:ó|aba|aron)|dobl(?:ó|aba|aron))', 'campanad(?:a|as)(?!\\s+de\\s+(?:alerta|atenci[oó]n))', 'ta[nñ]id(?:o|os)(?:\\s+de\\s+(?:la\\s+)?campana)?'],
    en: ['bell(?:s)?\\s+(?:toll(?:ed|ing)?|rang|ring(?:ing)?|chim(?:ed|ing))', '(?:toll(?:ed|ing)?|ring(?:ing)?|chim(?:ed|ing))\\s+of\\s+(?:the\\s+)?bell(?:s)?', 'church\\s+bell(?:s)?', 'bell\\s+tower\\s+(?:rang|tolled)']
  },
  'cerradura': {
    es: ['(?:gir(?:ó|aba|aron)|meti(?:ó|eron))\\s+la\\s+llave\\s+en\\s+la\\s+cerradura', '(?:la\\s+)?cerradura\\s+(?:chasque(?:ó|aba)|cedi(?:ó|a)|hizo\\s+clic|se\\s+abri(?:ó|a))', '(?:abri(?:ó|eron)|ech(?:ó|aron))\\s+el\\s+cerrojo', 'pestillo\\s+(?:corri(?:ó|a)|chasque(?:ó|aba))'],
    en: ['(?:turned|twisted)\\s+the\\s+key\\s+in\\s+the\\s+lock', 'lock\\s+(?:click(?:ed|ing)?|snapped|turned)', '(?:slid|drew|shot)\\s+the\\s+(?:bolt|latch)', 'deadbolt\\s+(?:clicked|snapped)']
  },
  'chapoteo': {
    es: ['chapote(?:o|os|ó|aba|aron|ando)', 'salpic(?:ó|aron|aba|aban)', '(?:cay(?:ó|eron)|salt(?:ó|aron))\\s+al\\s+agua'],
    en: ['splash(?:es|ed|ing)?(?!\\s+(?:of\\s+color|page|screen))', 'splatter(?:ed|ing)?\\s+(?:in\\s+the\\s+water|puddle)', 'slosh(?:ed|ing)?\\s+(?:through|in)\\s+(?:the\\s+)?(?:water|mud|puddle)']
  },
  'choque-espadas': {
    es: ['(?:chocaron|cruzaron|entrechocaron)\\s+(?:las|sus)?\\s*espadas', 'choque\\s+de\\s+(?:espadas|aceros|hojas)', '(?:aceros|espadas|hojas)\\s+(?:chocaron|crujieron|chispearon|resonaron)', '(?:par(?:ó|aba)|desvi(?:ó|aba))\\s+(?:el\\s+(?:golpe|tajo)|la\\s+estocada)\\s+con\\s+(?:su|la)\\s+espada'],
    en: ['(?:swords?|blades?|steel)\\s+(?:clash(?:ed|ing)?|clang(?:ed|ing)?|crossed|met|rang)', 'clash(?:ing)?\\s+of\\s+(?:swords|blades|steel)', 'parr(?:y|ied|ying)\\s+(?:the\\s+)?(?:blow|strike|blade|thrust)', 'ring(?:ing)?\\s+of\\s+crossing\\s+blades']
  },
  'cristal-rompe': {
    es: ['(?:se\\s+)?(?:rompi(?:ó|eron)|quebr(?:ó|aron)|estall(?:ó|aron)|hizo\\s+a[nñ]icos)\\s+(?:el|un|los)\\s+(?:cristal(?:es)?|vidrio(?:s)?|ventana(?:s)?|espejo)', '(?:cristal(?:es)?|vidrio(?:s)?|espejo)\\s+(?:se\\s+)?(?:rompi(?:ó|eron)|quebr(?:ó|aron)|estall(?:ó|aron)|cay(?:ó|eron)\\s+en\\s+pedazos)', 'estallido\\s+de\\s+(?:cristales|vidrios)'],
    en: ['(?:glass|window|mirror)\\s+(?:shatter(?:ed|ing)?|brok(?:e|en)|smash(?:ed|ing)?|crash(?:ed|ing)?)', '(?:shatter(?:ed|ing)?|brok(?:e|en)|smash(?:ed|ing)?)\\s+(?:the\\s+)?(?:glass|window|mirror)', 'sound\\s+of\\s+(?:shattering|breaking)\\s+glass']
  },
  'cuerno-guerra': {
    es: ['cuerno\\s+de\\s+(?:guerra|batalla|caza)', '(?:son(?:ó|aron|aba)|reson(?:ó|aron|aba)|sopl(?:ó|aron|aba))\\s+(?:el|un)\\s+cuerno', 'toque\\s+de\\s+cuerno'],
    en: ['(?:war|battle|hunting)\\s+horn(?:s)?', 'horn\\s+(?:sounded|blew|blasted|echoed)', '(?:blew|sounded)\\s+(?:the|a)\\s+horn']
  },
  'cuervo': {
    es: ['graznid(?:o|os)(?:\\s+de\\s+(?:un\\s+)?cuervos?)?', 'grazn(?:ó|aron|aba|aban)', '(?:un|el|los)\\s+cuervos?\\s+(?:grazn(?:ó|aba|aron)|sobrevol(?:ó|aron)|cruz(?:ó|aron))', 'bandada\\s+de\\s+cuervos'],
    en: ['(?:crow|raven)(?:s)?\\s+(?:caw(?:ed|ing)?|croak(?:ed|ing)?|screeched)', 'caw(?:s|ed|ing)?', 'croak(?:ing)?\\s+of\\s+(?:a\\s+)?(?:raven|crow)', 'murder\\s+of\\s+crows']
  },
  'derrumbe': {
    es: ['derrumb(?:e|es|ó|aron|aba)(?!\\s+(?:emocional|moral|econ[oó]mico|de\\s+la\\s+bolsa|del\\s+gobierno))', 'desprendimiento\\s+de\\s+(?:rocas|tierra|piedras)', '(?:se\\s+)?desplom(?:ó|aron)\\s+(?:el\\s+techo|la\\s+pared|el\\s+muro|la\\s+torre|las\\s+rocas)', 'alud\\s+de\\s+(?:rocas|piedras|nieve)'],
    en: ['(?:cave-in|landslide|rockslide|avalanche)(?!\\s+of\\s+(?:votes|emails|messages|orders))', '(?:ceiling|wall|roof|tower|cliff|bridge)\\s+(?:collapsed|crumbled|caved\\s+in)', 'crashing\\s+of\\s+(?:rocks|stones|rubble)']
  },
  'disparo': {
    es: ['dispar(?:o|os)(?!\\s+de\\s+(?:salida|los\\s+precios|la\\s+inflaci[oó]n))', 'dispar(?:ó|aron|aba)(?!\\s+los\\s+precios)', 'detonaci[oó]n\\s+de\\s+(?:un\\s+arma|una\\s+pistola|un\\s+rifle|un\\s+tiro)', 'tirote(?:o|os)'],
    en: ['gunshot(?:s)?', '(?:fired|shot)\\s+(?:a|the|his|her)\\s+(?:gun|pistol|rifle|shotgun|weapon)', 'bang\\s+of\\s+(?:a\\s+)?(?:gun|pistol|rifle)', 'rifle\\s+(?:cracked|fired|boomed)']
  },
  'escudo': {
    es: ['(?:golpe(?:ó|aron|aba)|impact(?:ó|aron)|choc(?:ó|aron)|estrell(?:ó|aron))\\s+(?:contra|en)\\s+(?:el|su)\\s+escudo', '(?:el|su)\\s+escudo\\s+(?:reson(?:ó|aba)|absorbi(?:ó|a)|detuvo|resist(?:ió|ía))', '(?:alz(?:ó|aron)|levant(?:ó|aron))\\s+(?:el|su|los)\\s+escudos?', 'muro\\s+de\\s+escudos'],
    en: ['(?:struck|hit|slammed|crashed|banged)\\s+(?:against|into|on)\\s+(?:his|her|the|their)?\\s*shield(?:s)?', 'shield\\s+(?:wall|ring|rang|splintered|blocked)', '(?:raised|locked)\\s+(?:his|her|their|the)?\\s*shields?', 'clang(?:ed|ing)?\\s+(?:against|on)\\s+(?:the\\s+)?shield']
  },
  'espada-desenvaina': {
    es: ['desenvain(?:ó|é|aba|aron|ar)\\s+(?:la|su|una)?\\s*espada', 'desenvain(?:ó|aba|aron)\\s+(?:el\\s+acero|la\\s+hoja|el\\s+sable|la\\s+daga)', 'sac(?:ó|aba|aron)\\s+(?:la|su)\\s+espada\\s+de\\s+la\\s+vaina', 'desnud(?:ó|aba)\\s+(?:el\\s+acero|la\\s+hoja|su\\s+espada)'],
    en: ['(?:drew|drawn|unsheath(?:e|ed|ing)|pull(?:ed|ing))\\s+(?:his|her|their|the|a)?\\s*(?:sword|blade|steel)(?:\\s+from\\s+(?:its|the)\\s+scabbard)?', 'unsheath(?:e|ed|ing)\\s+(?:a|the|his|her)?\\s*(?:sword|blade|dagger)', 'blade\\s+(?:slid|slipped)\\s+from\\s+(?:its|the)\\s+(?:scabbard|sheath)']
  },
  'explosion': {
    es: ['explosi[oó]n(?!\\s+(?:demogr[aá]fica|cultural|creativa|de\\s+(?:color|sabores|alegr[ií]a|emociones|datos)))', 'estall(?:ó|aron|aba)(?!\\s+(?:en\\s+(?:risas|llanto|aplausos|lágrimas|júbilo)|la\\s+(?:guerra|huelga|crisis)))', 'deton(?:ó|aron|aba)(?!\\s+(?:una\\s+crisis|el\\s+debate|la\\s+pol[eé]mica))', 'vol(?:ó|aron)\\s+por\\s+los\\s+aires'],
    en: ['(?<!(?:population|data|price|information)\\s)explosion(?:s)?(?!\\s+of\\s+(?:color|flavor|joy|emotion|data|population|creativity))', 'explod(?:e|ed|ing)(?!\\s+(?:with\\s+(?:laughter|joy|anger)|in\\s+popularity))', 'detonat(?:e|ed|ing|ion)', 'blast\\s+(?:shook|shattered|rocked|ripped)']
  },
  'flecha': {
    es: ['(?:dispar(?:ó|aron|aba)|solt(?:ó|aron|aba)|lanz(?:ó|aron|aba))\\s+(?:una|la)?\\s*flecha', '(?:una|la)\\s+flecha\\s+(?:silb(?:ó|aba)|vol(?:ó|aba)|surc(?:ó|aba)|se\\s+clav(?:ó|aba)|atraves(?:ó|aba))', 'lluvia\\s+de\\s+flechas', 'saeta(?:s)?\\s+(?:silb(?:ó|aron|aba)|vol(?:ó|aron))'],
    en: ['arrow(?:s)?\\s+(?:flew|whistled|hissed|struck|pierced|rained|sped)', '(?:loosed|fired|shot|let\\s+fly)\\s+(?:an|the)?\\s*arrow(?:s)?', 'hail\\s+of\\s+arrows', 'twang\\s+of\\s+(?:a|the)\\s+bowstring']
  },
  'fuego-enciende': {
    es: ['(?:encendi(?:ó|eron|a)|prendi(?:ó|eron|a)|aviv(?:ó|aron|a))\\s+(?:el\\s+fuego|la\\s+hoguera|la\\s+fogata|las\\s+llamas|la\\s+antorcha)', '(?:el\\s+fuego|la\\s+hoguera|la\\s+llama)\\s+(?:prendi(?:ó|a)|crepit(?:ó|aba)|estall(?:ó|aba)|cobr(?:ó|aba)\\s+vida)', 'crepit(?:ó|aba|aron)\\s+(?:el\\s+fuego|la\\s+hoguera|la\\s+le[nñ]a)'],
    en: ['(?:lit|lighted|kindled|ignited|sparked)\\s+(?:a|the)?\\s*(?:fire|campfire|bonfire|torch|flames?)', '(?:fire|flames?)\\s+(?:caught|roared\\s+to\\s+life|crackled|flared|erupted)', 'crackl(?:e|ed|ing)\\s+of\\s+(?:the\\s+)?(?:fire|flames)']
  },
  'galope': {
    es: ['galop(?:e|es|ó|aba|aban|aron|ando)(?!\\s+desbocado\\s+de\\s+(?:la\\s+inflaci[oó]n|los\\s+precios))', 'cascos?\\s+(?:golpe(?:aban|aron)|retumb(?:aban|aron)|tron(?:aban|aron))\\s+(?:el\\s+suelo|la\\s+tierra|el\\s+camino)', '(?:cabalg(?:ó|aba|aron)|corri(?:ó|eron))\\s+a\\s+galope', 'trote\\s+de\\s+caballos?'],
    en: ['gallop(?:s|ed|ing)?(?!\\s+inflation)', 'hooves?\\s+(?:thundered|pounded|drummed|beat)', 'thunder(?:ing)?\\s+of\\s+hooves', '(?:rode|charged)\\s+at\\s+(?:a\\s+)?(?:full\\s+)?gallop']
  },
  'golpe': {
    es: ['golpe\\s+seco(?!\\s+de\\s+(?:suerte|estado))', '(?:asest(?:ó|aron|aba)|descarg(?:ó|aron|aba)|propin(?:ó|aron|aba))\\s+(?:un|el)\\s+(?:golpe|pu[nñ]etazo|porrazo)', 'impact(?:ó|aron)\\s+con\\s+(?:un\\s+)?estruendo', 'pu[nñ]etazo(?:s)?'],
    en: ['(?:heavy|dull|sickening|hard)\\s+thud', '(?:landed|delivered|struck)\\s+(?:a|the)\\s+(?:heavy\\s+)?(?:blow|punch)(?!\\s+to\\s+the\\s+economy)', 'thud(?:ded|s)?\\s+(?:against|onto|into)']
  },
  'grito': {
    es: ['grit(?:o|os)(?!\\s+de\\s+(?:guerra|batalla|moda|gol))', 'grit(?:ó|aron|aba|aban)(?!\\s+de\\s+alegr[ií]a)', 'alarid(?:o|os)(?!\\s+de\\s+(?:guerra|batalla))', 'chillid(?:o|os|ó|aron|aba)'],
    en: ['scream(?:s|ed|ing)?(?!\\s+(?:fans|headlines|for\\s+attention))', 'shriek(?:s|ed|ing)?', 'yell(?:s|ed|ing)?(?!\\s+at\\s+the\\s+screen)']
  },
  'grito-guerra': {
    es: ['grito(?:s)?\\s+de\\s+guerra', 'alarido(?:s)?\\s+de\\s+(?:guerra|batalla|combate)', '(?:rugi(?:ó|eron)|bram(?:ó|aron)|lanz(?:ó|aron))\\s+(?:un\\s+)?grito\\s+de\\s+(?:guerra|batalla|carga)', 'clamor\\s+de\\s+guerra'],
    en: ['war\\s*cry', 'battle\\s+cry', '(?:roar(?:ed|ing)?|shout(?:ed|ing)?|bellow(?:ed|ing)?)\\s+(?:a\\s+)?(?:war|battle)\\s+cry']
  },
  'grunido': {
    es: ['gru[nñ]id(?:o|os)(?!\\s+de(?:l)?\\s+(?:(?:su|mi|tu)\\s+)?(?:est[oó]mago|tripa|vientre))', 'gru[nñ](?:ó|eron|ía|ían|endo)(?!\\s+(?:su\\s+est[oó]mago|el\\s+est[oó]mago))', 'regru[nñ](?:ó|aba)'],
    en: ['growl(?:s|ed|ing)?(?!\\s+(?:of\\s+(?:my|his|her|the)\\s+stomach|stomach))', 'snarl(?:s|ed|ing)?', 'grunt(?:s|ed|ing)?(?!\\s+work)']
  },
  'hechizo': {
    es: ['(?:lanz(?:ó|aba|aron)|conjur(?:ó|aba|aron)|pronunci(?:ó|aba|aron)|recit(?:ó|aba|aron))\\s+(?:un|el)?\\s*(?:hechizo|conjuro|sortilegio|encantamiento)', 'hechizo\\s+(?:estall(?:ó|aba)|brill(?:ó|aba)|envolvi(?:ó|a))(?!\\s+de\\s+(?:su\\s+mirada|sus\\s+ojos))', 'conjuro\\s+(?:arcano|antiguo|prohibido)'],
    en: ['(?:cast(?:ing)?|wove|chanted|uttered|spoke)\\s+(?:a|the|his|her)?\\s*(?:spell|incantation|hex|charm)', 'spell\\s+(?:erupted|flashed|crackled|struck)', 'incantation\\s+(?:echoed|rang|filled)']
  },
  'latido': {
    es: ['latid(?:o|os)(?!\\s+de\\s+la\\s+ciudad)', '(?:su|mi|el)\\s+coraz[oó]n\\s+(?:lati(?:ó|a)|palpit(?:ó|aba)|golpe(?:ó|aba)\\s+(?:en|contra)\\s+(?:el|su)\\s+pecho|retumb(?:ó|aba))', 'pulso\\s+(?:acelerado|retumb(?:ó|aba)\\s+en\\s+sus\\s+sienes)'],
    en: ['heartbeat(?:s)?(?!\\s+away\\s+from)', '(?:his|her|my|their|the)\\s+heart\\s+(?:pounded|thumped|raced|hammered|beat\\s+fast)', 'thump(?:ing)?\\s+of\\s+(?:his|her|my)\\s+heart']
  },
  'lluvia-empieza': {
    es: ['(?:empez(?:ó|aba|aron)|comenz(?:ó|aba|aron)|rompi(?:ó|a))\\s+a\\s+llover', 'cay(?:ó|eron|endo)\\s+(?:las?\\s+primeras?\\s+gotas?|un\\s+aguacero|la\\s+lluvia)', 'se\\s+desat(?:ó|aba)\\s+(?:la\\s+lluvia|el\\s+aguacero|la\\s+tormenta)', 'aguacero\\s+(?:repentino|súbito|cayó)'],
    en: ['(?:started|began|starting|beginning)\\s+to\\s+rain', 'rain\\s+(?:started|began|fell|poured|came\\s+down)', 'first\\s+(?:rain)?drops?\\s+fell', '(?:downpour|drizzle)\\s+(?:started|began|fell)']
  },
  'multitud': {
    es: ['(?:la\\s+)?multitud\\s+(?:rugi(?:ó|a)|grit(?:ó|aba)|vitore(?:ó|aba)|murmur(?:ó|aba)|clam(?:ó|aba)|abuche(?:ó|aba))', '(?:el\\s+)?gent[ií]o\\s+(?:rugi(?:ó|a)|grit(?:ó|aba)|murmur(?:ó|aba))', 'murmullo\\s+de\\s+(?:la\\s+)?multitud', 'clamor\\s+de\\s+(?:la\\s+)?multitud'],
    en: ['(?:the\\s+)?crowd\\s+(?:roared|cheered|chanted|murmured|gasped|booed|shouted)', 'roar\\s+of\\s+the\\s+crowd', 'murmur(?:ing)?\\s+of\\s+the\\s+crowd', 'mob\\s+(?:roared|shouted|surged)']
  },
  'ola-rompe': {
    es: ['(?:las?\\s+)?olas?\\s+(?:romp(?:ía|ían|ieron|ió)|estrell(?:ó|aba|aron)|azot(?:ó|aba|aron)|choc(?:ó|aba|aron))', '(?:rompi(?:ó|eron)|estrell(?:ó|aron))\\s+(?:la|una)\\s+ola', 'oleaje\\s+(?:furioso|bravo|romp(?:ía|iendo))', 'marea\\s+(?:golpe(?:ó|aba)|azot(?:ó|aba))\\s+(?:las?\\s+rocas?|la\\s+costa|el\\s+casco)'],
    en: ['wave(?:s)?\\s+(?:crash(?:ed|ing)?|brok(?:e|en)|break(?:ing)?|smash(?:ed|ing)?|slamm(?:ed|ing)?)\\s+(?:against|onto|upon|on)', 'crash(?:ing)?\\s+(?:of\\s+the\\s+)?waves?', 'surf\\s+(?:crash(?:ed|ing)?|pounded|roared)', 'breakers?\\s+(?:crash(?:ed|ing)?|roared)']
  },
  'oscuridad': {
    es: ['(?:cay(?:ó|a)|descendi(?:ó|a)|se\\s+cerni(?:ó|a))\\s+la\\s+oscuridad', '(?:sumi(?:ó|eron)|envolvi(?:ó|eron)|trag(?:ó|aron))\\s+en\\s+(?:la|una)\\s+oscuridad\\s+(?:absoluta|total|espesa)', 'tinieblas\\s+(?:cayeron|avanzaron|cubrieron)'],
    en: ['darkness\\s+(?:fell|descended|swallowed|crept|engulfed|closed\\s+in)', 'plunged\\s+into\\s+(?:total\\s+|pitch\\s+)?darkness', 'pitch\\s+black\\s+darkness']
  },
  'portal': {
    es: ['(?:se\\s+)?abri(?:ó|a|eron)\\s+(?:un|el)\\s+portal(?!\\s+(?:web|de\\s+noticias|inmobiliario|del\\s+edificio))', 'portal\\s+(?:m[aá]gico|dimensional|arcano|oscuro|brillante|se\\s+abri(?:ó|a)|zumb(?:ó|aba))', '(?:cruz(?:ó|aron)|atraves(?:ó|aron))\\s+el\\s+portal(?!\\s+(?:web|de\\s+entrada))'],
    en: ['portal\\s+(?:open(?:ed|ing)?|swirl(?:ed|ing)?|hummed|glowed|tore\\s+open)', '(?:opened|tore\\s+open|stepped\\s+through)\\s+(?:a|the)\\s+portal(?!\\s+(?:to\\s+the\\s+website|online))', '(?:dimensional|magic(?:al)?|arcane)\\s+portal']
  },
  'portazo': {
    es: ['portaz(?:o|os)', '(?:cerr(?:ó|aron|aba)|azot(?:ó|aron|aba))\\s+la\\s+puerta\\s+(?:de\\s+golpe|con\\s+fuerza|tras\\s+de\\s+s[ií])', 'la\\s+puerta\\s+se\\s+cerr(?:ó|aba)\\s+de\\s+golpe'],
    en: ['slamm(?:ed|ing)\\s+(?:the|a)\\s+door', '(?:the|a)\\s+door\\s+slamm(?:ed|ing)(?:\\s+shut)?', 'slam\\s+of\\s+(?:the|a)\\s+door']
  },
  'puerta-cruje': {
    es: ['(?:la\\s+)?puerta\\s+(?:cruj(?:ió|ía)|chirri(?:ó|aba)|rechin(?:ó|aba))', '(?:bisagras?|goznes?)\\s+(?:cruj(?:ieron|ían)|chirri(?:aron|aban)|rechin(?:aron|aban))', 'crujid(?:o|os)\\s+de\\s+(?:la\\s+puerta|las\\s+bisagras|madera)'],
    en: ['door\\s+(?:creak(?:ed|ing)?|groan(?:ed|ing)?|squeak(?:ed|ing)?)', '(?:creak(?:ed|ing)?|squeak(?:ed|ing)?)\\s+(?:open|hinges?)', '(?:rusty\\s+)?hinges?\\s+(?:creak(?:ed|ing)?|squeak(?:ed|ing)?|groan(?:ed|ing)?)']
  },
  'puerta-golpe': {
    es: ['(?:llam(?:ó|aba|aron|é)|toc(?:ó|aba|aron|é)|golpe(?:ó|aba|aron|é))\\s+(?:a|en)\\s+la\\s+puerta', '(?:golpearon|aporrearon|golpe[oó])\\s+la\\s+puerta', 'nudillos\\s+(?:golpearon|tocaron)\\s+(?:la\\s+puerta|la\\s+madera)', 'toc-toc'],
    en: ['knock(?:ed|ing|s)?\\s+(?:on|at)\\s+the\\s+door', '(?:pounded|banged|rapped|hammered)\\s+(?:on|at)\\s+the\\s+door', 'knock\\s+at\\s+the\\s+door', 'rap\\s+on\\s+the\\s+door']
  },
  'relincho': {
    es: ['relinch(?:o|os|ó|aba|aban|aron|ando)', '(?:el|un)\\s+caballo\\s+(?:resopl(?:ó|aba)|relinch(?:ó|aba))'],
    en: ['neigh(?:s|ed|ing)?', 'whinn(?:y|ied|ying|ies)', '(?:horse|steed|mare|stallion)\\s+(?:neigh(?:ed|ing)|whinn(?:ied|ying))']
  },
  'reloj': {
    es: ['tic-?tac(?!\\s+de\\s+(?:la\\s+vida|reloj\\s+biol[oó]gico))', '(?:el\\s+)?reloj\\s+(?:marc(?:ó|aba)|dio\\s+las\\s+(?:doce|campanadas)|son(?:ó|aba)|hizo\\s+tic-?tac)(?!\\s+biol[oó]gico)', 'manecillas?\\s+del\\s+reloj\\s+(?:avanz(?:ó|aban|aron)|marcaron)', 'campanadas?\\s+del\\s+reloj'],
    en: ['tick(?:ing)?\\s+of\\s+(?:the|a)\\s+clock', '(?<!biological\\s)clock\\s+(?:ticked|chimed|struck\\s+(?:twelve|midnight|the\\s+hour))', 'tick-?tock']
  },
  'risa-malvada': {
    es: ['(?:risa|carcajada)\\s+(?:malvada|cruel|siniestra|macabra|fr[ií]a|burlona|helada)', '(?:ri[oó]|solt(?:ó|aba))\\s+(?:una\\s+)?(?:risa|carcajada)\\s+(?:siniestra|malvada|cruel|macabra)', 'carcajada\\s+reson(?:ó|aba)\\s+en\\s+la\\s+(?:oscuridad|penumbra|sala)'],
    en: ['(?:evil|wicked|cruel|sinister|maniacal|chilling|cold)\\s+laugh(?:ter|ed|ing)?', '(?:cackl(?:e|ed|ing)|snicker(?:ed|ing))\\s+(?:wickedly|cruelly|madly|sinisterly)', 'laughed\\s+(?:wickedly|cruelly|sinisterly|maniacally)']
  },
  'rugido': {
    es: ['rugid(?:o|os)(?!\\s+de(?:l)?\\s+(?:motor|tr[aá]fico|est[oó]mago|multitud))', 'rugi(?:ó|eron|a|an)(?!\\s+(?:el\\s+motor|su\\s+est[oó]mago|la\\s+multitud))', 'bramid(?:o|os)\\s+(?:de\\s+(?:la\\s+bestia|un\\s+le[oó]n|un\\s+drag[oó]n|un\\s+oso))'],
    en: ['roar(?:s|ed|ing)?(?!\\s+(?:of\\s+(?:the\\s+)?(?:engine|crowd|traffic|laughter)|with\\s+laughter))', '(?:beast|lion|dragon|monster|bear)\\s+roar(?:ed|ing)?']
  },
  'siseo': {
    es: ['sise(?:o|os|ó|aba|aron|ando)', 'silbid(?:o|os)\\s+de\\s+(?:una\\s+)?serpiente', '(?:serpiente|v[ií]bora|cobra)\\s+(?:sise(?:ó|aba)|silb(?:ó|aba))'],
    en: ['hiss(?:es|ed|ing)?(?!\\s+(?:of\\s+steam))', '(?:snake|serpent|viper)\\s+hiss(?:ed|ing)?']
  },
  'tambores-guerra': {
    es: ['tambores?\\s+de\\s+(?:guerra|batalla)', '(?:redobl(?:ó|aron|aba)|retumb(?:ó|aron|aba)|son(?:ó|aron|aba))\\s+(?:el|los)\\s+tambores?', 'redoble\\s+de\\s+tambores'],
    en: ['war\\s+drum(?:s)?', 'drums?\\s+(?:of\\s+war|beat(?:ing)?|boomed|rolled|thundered)', 'drumbeat(?:s)?']
  },
  'trueno': {
    es: ['truenos?(?!\\s+de\\s+(?:aplausos|risas))', 'tron(?:ó|aba|aban|aron)(?!\\s+(?:contra|en\\s+su\\s+contra))', 'retumb(?:ó|aba|aban|aron)\\s+(?:el\\s+cielo|en\\s+el\\s+cielo|un\\s+trueno|la\\s+tormenta)', 'estruendo\\s+(?:de(?:l)?\\s+)?trueno'],
    en: ['thunder(?:s|ed|ing)?(?!\\s+(?:storm\\s+warning|of\\s+applause))', 'thunderclap(?:s)?', 'thunderbolt(?:s)?', 'rumbl(?:e|ed|ing)\\s+(?:of\\s+)?thunder']
  },
  'viento-fuerte': {
    es: ['viento\\s+(?:fuerte|helado|feroz|furioso|cortante|gélido)', '(?:aull(?:ó|aba)|silb(?:ó|aba)|rugi(?:ó|a)|sopl(?:ó|aba))\\s+el\\s+viento', 'el\\s+viento\\s+(?:aull(?:ó|aba)|silb(?:ó|aba)|rugi(?:ó|a)|sopl(?:ó|aba)|azot(?:ó|aba))', 'r[aá]fagas?\\s+de\\s+viento', 'vendaval(?:es)?(?!\\s+(?:de\\s+(?:críticas|emociones|cambios)))'],
    en: ['(?:howl(?:ed|ing)?|roar(?:ed|ing)?|whistl(?:e|ed|ing))\\s+(?:of\\s+the\\s+)?wind', '(?:strong|fierce|icy|biting|wild|cold)\\s+wind(?:s)?', 'wind\\s+(?:howled|roared|whistled|blew|lashed|whipped)', 'gust(?:s)?\\s+of\\s+wind', 'gale(?:s)?(?!\\s+(?:of\\s+laughter))']
  }
};

// Comentarios de Obsidian (%%…%%): no se leen. Se cambian por espacios conservando los saltos de línea (las posiciones
// no se mueven) y se devuelven las marcas %%sfx: id%% con su posición
function stripComments(text) {
  const marks = [];
  const out = text.replace(/%%([\s\S]*?)%%/g, (whole, inner, index) => {
    const m = inner.match(/^\s*sfx\s*:\s*([\p{L}\p{N}_-]+)\s*$/iu);
    if (m) marks.push({ index, id: normalizeName(m[1]) });
    return whole.replace(/[^\n]/g, ' ');
  });
  return { text: out, marks };
}

const sfxRegexCache = new WeakMap();
function compileSfx(dict, lang) {
  let byLang = sfxRegexCache.get(dict);
  if (!byLang) sfxRegexCache.set(dict, (byLang = {}));
  if (!byLang[lang]) {
    byLang[lang] = Object.entries(dict)
      .filter(([, words]) => words[lang] && words[lang].length)
      .map(([id, words]) => [id, new RegExp(`(?<![\\p{L}\\p{N}])(?:${words[lang].join('|')})(?![\\p{L}\\p{N}])`, 'iu')]);
  }
  return byLang[lang];
}

// Efecto automático de una frase: el primero que aparece, uno por frase. ratio: posición de la palabra en la frase (0–1)
function sfxCue(clean, lang, dict = SFX_WORDS) {
  let best = null;
  for (const [id, re] of compileSfx(dict, lang)) {
    const m = re.exec(clean);
    if (m && (!best || m.index < best.index)) best = { id, index: m.index };
  }
  return best ? { id: best.id, ratio: best.index / clean.length, auto: true } : null;
}

// Pausa mínima entre efectos automáticos; state.lastAuto guarda el último (en segundos de la misma línea de tiempo)
function allowCue(cue, at, state, cooldownS = SFX_COOLDOWN_S) {
  if (!cue.auto) return true;
  if (state.lastAuto != null && at - state.lastAuto < cooldownS) return false;
  state.lastAuto = at;
  return true;
}

// Eventos del fondo para una frase que empieza en startS (segundos). Lo usan la lectura y la exportación, para que el
// WAV suene igual que la lectura. sentence: { cues, heading, chapter, paragraphEnd }; speechS: voz sin la pausa final
function sentenceTimeline(sentence, speechS, profile, state, startS = 0) {
  const events = [];
  if (profile.duck) {
    // Los títulos se leen con el fondo arriba; tras un párrafo el fondo «respira» hasta la frase siguiente
    if (sentence.heading) events.push({ type: 'duck', at: startS, value: 1, seconds: DUCK_UP_S });
    else {
      events.push({ type: 'duck', at: startS, value: DUCK_GAIN, seconds: DUCK_DOWN_S });
      if (sentence.paragraphEnd) events.push({ type: 'duck', at: startS + speechS, value: 1, seconds: DUCK_UP_S });
    }
  }
  if (sentence.chapter && profile.stinger) events.push({ type: 'stinger', at: startS });
  for (const cue of sentence.cues || []) {
    if (cue.auto && !profile.sfx) continue;
    const at = startS + Math.min(Math.max(cue.ratio, 0), 0.95) * speechS;
    if (allowCue(cue, at, state)) events.push({ type: 'sfx', id: cue.id, at });
  }
  return events;
}

// Un piper.exe con el modelo cargado, que recibe una línea JSON por frase: evita recargar el modelo cada vez
class PiperProcess {
  constructor(exe, modelPath, lowPriority = false) {
    this.modelPath = modelPath;
    this.dead = false;
    this.pending = null;
    this.buffer = '';
    // Piper cae (0xC0000409) con ñ, acentos o emojis en la ruta de su carpeta: se ejecuta desde ella con rutas relativas
    const cwd = path.dirname(exe);
    const args = ['--model', path.relative(cwd, modelPath), '--json-input', '--sentence_silence', '0', '--quiet'];
    if (fs.existsSync(path.join(cwd, 'espeak-ng-data'))) args.push('--espeak_data', 'espeak-ng-data');
    this.child = spawn(exe, args, { cwd, stdio: ['pipe', 'pipe', 'ignore'] });
    // Exportación: el sistema atiende antes a la lectura
    if (lowPriority && this.child.pid) {
      try { os.setPriority(this.child.pid, os.constants.priority.PRIORITY_LOW); } catch (e) {}
    }
    this.fail = (err) => {
      this.dead = true;
      if (this.pending) this.pending.reject(err);
      this.pending = null;
    };
    this.child.stdout.on('data', (chunk) => {
      this.buffer += chunk;
      if (this.buffer.includes('\n')) {
        this.buffer = '';
        const pending = this.pending;
        this.pending = null;
        if (pending) pending.resolve();
      }
    });
    this.child.stdin.on('error', this.fail);
    this.child.on('error', this.fail);
    this.child.on('close', (code) => this.fail(new Error(`Piper exited with code ${code}`)));
  }

  synth(request) {
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
      this.child.stdin.write(JSON.stringify(request) + '\n', 'utf8');
    });
  }

  kill() {
    // No esperar a 'close': la cola debe quedar libre de inmediato
    this.fail(new Error('Piper cancelado'));
    try { this.child.kill(); } catch (e) {}
  }
}

// --- FONDO SONORO ---
const MUSIC_XFADE_S = 4;
const AUDIO_TYPES = { ogg: 'audio/ogg', opus: 'audio/ogg', oga: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', flac: 'audio/flac', webm: 'audio/webm' };
const AUDIO_EXTENSIONS = Object.keys(AUDIO_TYPES);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function arrayBufferOf(buf) {
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

function rampTo(param, value, now, seconds) {
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + Math.max(0.02, seconds));
}

// Envolvente de ducking a partir de los eventos 'duck' de sentenceTimeline (tiempos en la línea del contexto).
// Devuelve el valor en que queda, para continuar en el bloque siguiente de una exportación
// Si el evento siguiente llega antes de que termine una rampa (pausa de párrafo de 200 ms frente a una subida de
// 1,5 s), esa rampa se corta en el valor que alcanzó: así no queda una rampa vieja que vuelva a subir el fondo
function applyDuck(param, events, now, from) {
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  let value = from;
  const ducks = events.filter((x) => x.type === 'duck').sort((a, b) => a.at - b.at);
  ducks.forEach((e, i) => {
    const at = Math.max(e.at, now);
    const end = at + e.seconds;
    const next = ducks[i + 1] && Math.max(ducks[i + 1].at, now);
    param.setValueAtTime(value, at);
    if (next !== undefined && next < end) {
      value += (e.value - value) * ((next - at) / e.seconds);
      param.linearRampToValueAtTime(value, next);
    } else {
      param.linearRampToValueAtTime(e.value, end);
      value = e.value;
    }
  });
  return value;
}

// Realce de capítulo: la música sube +4 dB, se mantiene y vuelve
function boostMusic(param, base, at) {
  param.cancelScheduledValues(at);
  param.setValueAtTime(base, at);
  param.linearRampToValueAtTime(base * STINGER_BOOST, at + 0.5);
  param.setValueAtTime(base * STINGER_BOOST, at + STINGER_HOLD_S);
  param.linearRampToValueAtTime(base, at + STINGER_HOLD_S + 2);
}

const SFX_GAIN = 2; // Los efectos por encima del fondo (el maestro los baja con él)
const SFX_CACHE = 12;

// Dos capas: ambiente en bucle sin hueco (AudioBuffer corto) y música en streaming (<audio> desde un Blob
// comprimido, sin decodificar el tema entero) con fundido cruzado entre temas. En pausa se suspende el AudioContext.
// scene: { key, ambience: ruta | null, ambienceGain, music: [rutas], musicGain }
class AmbiencePlayer {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.key = null;
    this.volume = 0.2;
    this.token = 0;
    this.timer = null;
    this.amb = null;
    this.music = null;
    this.duck = null;
    this.sfxGain = null;
    this.sfxBuffers = new Map(); // ruta → AudioBuffer; los últimos SFX_CACHE usados
    this.scheduled = new Set();
    this.sfxToken = 0;
  }

  // Capas → duck (baja con la voz) → master; efectos → sfxGain → master (no se atenúan con la voz)
  ensureContext() {
    if (this.ctx) return;
    this.ctx = new AudioContext({ latencyHint: 'playback' });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.ctx.destination);
    this.duck = this.ctx.createGain();
    this.duck.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = SFX_GAIN;
    this.sfxGain.connect(this.master);
  }

  // Programa los eventos de una frase (sentenceTimeline con startS = ctx.currentTime). sfxFile(id) → ruta o null
  schedule(events, sfxFile) {
    if (!this.ctx || this.ctx.state !== 'running' || !this.key) return;
    const now = this.ctx.currentTime;
    if (events.some((e) => e.type === 'duck')) applyDuck(this.duck.gain, events, now, this.duck.gain.value);
    for (const e of events) {
      if (e.type === 'stinger') {
        if (this.music) boostMusic(this.music.gain.gain, this.music.base, Math.max(e.at, now));
        const file = sfxFile('golpe-orquestal');
        if (file) this.playSfx(file, e.at);
      } else if (e.type === 'sfx') {
        const file = sfxFile(e.id);
        if (file) this.playSfx(file, e.at);
      }
    }
  }

  async loadSfx(file) {
    let buffer = this.sfxBuffers.get(file);
    if (buffer) {
      this.sfxBuffers.delete(file); // Al final: usado hace poco
    } else {
      buffer = await this.ctx.decodeAudioData(arrayBufferOf(await fs.promises.readFile(file)));
    }
    this.sfxBuffers.set(file, buffer);
    while (this.sfxBuffers.size > SFX_CACHE) this.sfxBuffers.delete(this.sfxBuffers.keys().next().value);
    return buffer;
  }

  async playSfx(file, at) {
    const token = this.sfxToken;
    const ctx = this.ctx;
    let buffer;
    try {
      buffer = await this.loadSfx(file);
    } catch (e) {
      console.error('Vocalis: efecto', file, e);
      return;
    }
    // Cancelado (pausa, salto, stop) o llegó tarde a su palabra: no suena
    if (token !== this.sfxToken || ctx !== this.ctx || ctx.currentTime - at > 0.5) return;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.sfxGain);
    src.onended = () => {
      src.disconnect();
      this.scheduled.delete(src);
    };
    this.scheduled.add(src);
    src.start(Math.max(at, ctx.currentTime));
  }

  // Al pausar, saltar o detener: nada programado suena después, y el fondo vuelve a su nivel
  cancelScheduled() {
    this.sfxToken++;
    for (const src of this.scheduled) {
      try { src.stop(); } catch (e) {}
      src.disconnect();
    }
    this.scheduled.clear();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    rampTo(this.duck.gain, 1, now, 0.3);
    if (this.music) rampTo(this.music.gain.gain, this.music.base, now, 0.3);
  }

  fadeTo(value, seconds) {
    if (this.ctx) rampTo(this.master.gain, value, this.ctx.currentTime, seconds);
  }

  clearTimer() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  async play(scene, volume) {
    this.volume = volume;
    this.clearTimer();
    // Otra lectura, escena o perfil: nada de lo programado antes sigue, y el fondo vuelve a su nivel sin ducking
    this.cancelScheduled();
    if (!scene) {
      this.stop();
      return;
    }
    // Misma escena (p. ej. stop + play al reabrir la lectura): seguir sin cortar
    const sig = scene.sig || scene.key;
    if (this.ctx && this.sig === sig) {
      this.token++; // Invalida una carga en curso de otra escena (A → B → A rápido)
      this.resume();
      return;
    }
    const token = ++this.token;
    if (this.ctx && this.key) {
      this.fadeTo(0, 0.4);
      await sleep(450);
      if (token !== this.token) return;
    }
    this.releaseLayers();
    // key y sig solo quedan al terminar de cargar: si una pausa o un stop interrumpe la carga, el próximo play recarga
    this.key = null;
    this.sig = null;
    this.ensureContext();
    rampTo(this.master.gain, 0, this.ctx.currentTime, 0.02);
    try {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      if (token !== this.token) return;
      if (scene.ambience) {
        const data = await fs.promises.readFile(scene.ambience);
        const buffer = await this.ctx.decodeAudioData(arrayBufferOf(data));
        if (token !== this.token) return;
        const gain = this.ctx.createGain();
        gain.gain.value = scene.ambienceGain;
        gain.connect(this.duck);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        src.connect(gain);
        src.start(0, Math.random() * buffer.duration); // Cada sesión empieza en otro punto del bucle
        this.amb = { src, gain };
      }
      if (scene.music && scene.music.length) this.startMusic(scene.music, scene.musicGain);
    } catch (e) {
      console.error('Vocalis: no se pudo cargar el fondo', e);
    }
    if (token !== this.token) return;
    this.key = scene.key;
    this.sig = sig;
    this.fadeTo(this.volume, 1);
  }

  startMusic(files, gainValue) {
    const gain = this.ctx.createGain();
    gain.gain.value = gainValue;
    gain.connect(this.duck);
    const decks = [0, 1].map(() => {
      const el = new Audio();
      el.preload = 'auto';
      const deckGain = this.ctx.createGain();
      deckGain.gain.value = 0;
      const source = this.ctx.createMediaElementSource(el);
      source.connect(deckGain);
      deckGain.connect(gain);
      return { el, source, gain: deckGain, url: null, handedOff: false };
    });
    this.music = { order: shuffle(files.slice()), pos: -1, decks, cur: 1, gain, base: gainValue };
    this.nextTrack(0.05);
  }

  async nextTrack(fadeSeconds) {
    const m = this.music;
    if (!m) return;
    m.pos = (m.pos + 1) % m.order.length;
    const file = m.order[m.pos];
    const prev = m.decks[m.cur];
    m.cur = 1 - m.cur;
    const deck = m.decks[m.cur];
    let data;
    try {
      data = await fs.promises.readFile(file);
    } catch (e) {
      console.error('Vocalis: no se pudo leer la música', file, e);
      return;
    }
    if (this.music !== m) return;
    this.unloadDeck(deck);
    deck.url = URL.createObjectURL(new Blob([data], { type: AUDIO_TYPES[path.extname(file).slice(1).toLowerCase()] || '' }));
    deck.el.src = deck.url;
    deck.handedOff = false;
    // Al faltar MUSIC_XFADE_S segundos entra el siguiente tema en el otro reproductor
    const handOff = (seconds) => {
      if (deck.handedOff || this.music !== m || m.decks[m.cur] !== deck) return;
      deck.handedOff = true;
      this.nextTrack(seconds);
    };
    deck.el.ontimeupdate = () => {
      const left = deck.el.duration - deck.el.currentTime;
      if (Number.isFinite(left) && left <= MUSIC_XFADE_S) handOff(Math.max(0.3, left));
    };
    deck.el.onended = () => handOff(0.3);
    const now = this.ctx.currentTime;
    rampTo(deck.gain.gain, 1, now, fadeSeconds);
    rampTo(prev.gain.gain, 0, now, fadeSeconds);
    try {
      await deck.el.play();
    } catch (e) {
      if (e.name !== 'AbortError') console.error('Vocalis: música', e);
    }
    setTimeout(() => {
      if (this.music === m && m.decks[m.cur] !== prev) this.unloadDeck(prev);
    }, (fadeSeconds + 0.5) * 1000);
  }

  unloadDeck(deck) {
    deck.el.ontimeupdate = null;
    deck.el.onended = null;
    try {
      deck.el.pause();
      deck.el.removeAttribute('src');
      deck.el.load();
    } catch (e) {}
    if (deck.url) URL.revokeObjectURL(deck.url);
    deck.url = null;
  }

  pause() {
    if (!this.ctx) return;
    this.token++; // Una carga en curso no debe sonar en pausa
    this.cancelScheduled();
    this.clearTimer();
    this.fadeTo(0, 0.6);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (!this.ctx) return;
      if (this.music) for (const deck of this.music.decks) deck.el.pause();
      this.ctx.suspend(); // CPU en reposo mientras la lectura está en pausa
    }, 700);
  }

  resume() {
    if (!this.ctx) return;
    this.clearTimer();
    this.ctx.resume();
    if (this.music) {
      const deck = this.music.decks[this.music.cur];
      if (deck.url && deck.el.paused) deck.el.play().catch(() => {});
    }
    this.fadeTo(this.volume, 1);
  }

  setVolume(volume) {
    this.volume = volume;
    if (this.ctx && this.ctx.state === 'running' && !this.timer) this.fadeTo(volume, 0.3);
  }

  stop() {
    if (!this.ctx) return;
    this.token++;
    this.cancelScheduled();
    this.clearTimer();
    this.fadeTo(0, 0.6);
    this.timer = setTimeout(() => this.release(), 700);
  }

  release() {
    this.clearTimer();
    this.token++;
    this.cancelScheduled();
    this.releaseLayers();
    this.sfxBuffers.clear();
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = null;
    this.master = null;
    this.duck = null;
    this.sfxGain = null;
    this.key = null;
    this.sig = null;
  }

  releaseLayers() {
    if (this.amb) {
      try { this.amb.src.stop(); } catch (e) {}
      this.amb.src.disconnect();
      this.amb.gain.disconnect();
      this.amb = null;
    }
    if (this.music) {
      for (const deck of this.music.decks) {
        this.unloadDeck(deck);
        deck.source.disconnect();
        deck.gain.disconnect();
      }
      this.music.gain.disconnect();
      this.music = null;
    }
  }
}

// Mezcla offline de la voz con el fondo, por bloques: estéreo a 44,1 kHz para que el fondo conserve brillo y espacio.
// La posición de cada capa sigue de un bloque al siguiente.
// shortcut: los temas de música se encadenan sin fundido; agregar fundido si alguien lo nota en las exportaciones.
const MIX_RATE = 44100;
class ExportMixer {
  // profile y sfxFile(id): los mismos de la lectura, para que el WAV suene igual (efectos, realce y ducking)
  constructor(scene, volume, profile = NO_PROFILE, sfxFile = () => null) {
    this.scene = scene;
    this.volume = volume;
    this.profile = profile;
    this.sfxFile = sfxFile;
    this.ambBuffer = null;
    this.ambPos = 0;
    this.musicOrder = shuffle((scene.music || []).slice());
    this.musicIdx = 0;
    this.musicBuffer = null;
    this.musicOffset = 0;
    this.elapsed = 0; // Segundos ya mezclados: la línea de tiempo de los efectos sigue entre bloques
    this.cueState = {};
    this.duckValue = 1;
    this.sfxBuffers = new Map();
    this.carry = []; // Colas de efectos que pasan al bloque siguiente: [{ buffer, offset }]
  }

  // Cada archivo exportado empieza limpio: sin colas de efectos, ducking ni pausa mínima del capítulo anterior
  resetItem() {
    this.elapsed = 0;
    this.cueState = {};
    this.duckValue = 1;
    this.carry = [];
  }

  async sfxBuffer(id) {
    const file = this.sfxFile(id);
    if (!file) return null;
    if (!this.sfxBuffers.has(file)) {
      if (this.sfxBuffers.size >= SFX_CACHE) this.sfxBuffers.delete(this.sfxBuffers.keys().next().value);
      this.sfxBuffers.set(file, await this.decode(file).catch(() => null));
    }
    return this.sfxBuffers.get(file);
  }

  // metas: [{ sentence, samples, pauseS }] de las frases del bloque, en orden
  timeline(metas, voiceRate) {
    const events = [];
    let at = this.elapsed;
    for (const m of metas) {
      const seconds = m.samples / voiceRate;
      events.push(...sentenceTimeline(m.sentence, Math.max(0, seconds - m.pauseS), this.profile, this.cueState, at));
      at += seconds;
    }
    return events.map((e) => Object.assign({}, e, { at: e.at - this.elapsed }));
  }

  async decode(file) {
    const data = await fs.promises.readFile(file);
    return new OfflineAudioContext(2, 1, MIX_RATE).decodeAudioData(arrayBufferOf(data));
  }

  async init() {
    if (this.scene.ambience) this.ambBuffer = await this.decode(this.scene.ambience);
  }

  async currentMusic() {
    if (!this.musicBuffer && this.musicOrder.length) {
      this.musicBuffer = await this.decode(this.musicOrder[this.musicIdx % this.musicOrder.length]);
      this.musicOffset = 0;
    }
    return this.musicBuffer;
  }

  // pcm: Buffer Int16 mono de la voz a voiceRate. Devuelve Int16 estéreo intercalado a MIX_RATE
  async mix(pcm, voiceRate, metas = []) {
    const samples = pcm.length >> 1;
    if (samples === 0) return Buffer.alloc(0);
    const duration = samples / voiceRate;
    const frames = Math.ceil(duration * MIX_RATE);
    const ctx = new OfflineAudioContext(2, frames, MIX_RATE);
    const events = this.timeline(metas, voiceRate);
    this.elapsed += duration;

    // Fondo → duck → salida; efectos → sfxGain → salida (como en AmbiencePlayer)
    const duck = ctx.createGain();
    duck.connect(ctx.destination);
    this.duckValue = applyDuck(duck.gain, events, 0, this.duckValue);
    const sfxGain = ctx.createGain();
    sfxGain.gain.value = this.volume * SFX_GAIN;
    sfxGain.connect(ctx.destination);
    const next = [];
    const playBuffer = (buffer, at, offset = 0) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(sfxGain);
      src.start(at, offset);
      // shortcut: una cola que no entra en el bloque sigue en el siguiente; un efecto más largo que un bloque (60 s) se corta
      if (at + buffer.duration - offset > duration) next.push({ buffer, offset: offset + duration - at });
    };
    for (const c of this.carry) playBuffer(c.buffer, 0, c.offset);
    for (const e of events) {
      if (e.type !== 'sfx' && e.type !== 'stinger') continue;
      const buffer = await this.sfxBuffer(e.type === 'stinger' ? 'golpe-orquestal' : e.id);
      if (buffer) playBuffer(buffer, e.at);
    }
    this.carry = next;

    const voice = ctx.createBuffer(1, samples, voiceRate);
    const channel = voice.getChannelData(0);
    for (let i = 0; i < samples; i++) channel[i] = pcm.readInt16LE(i * 2) / 32768;
    const voiceSrc = ctx.createBufferSource();
    voiceSrc.buffer = voice;
    voiceSrc.connect(ctx.destination);
    voiceSrc.start(0);

    if (this.ambBuffer) {
      const gain = ctx.createGain();
      gain.gain.value = this.volume * this.scene.ambienceGain;
      gain.connect(duck);
      const src = ctx.createBufferSource();
      src.buffer = this.ambBuffer;
      src.loop = true;
      src.connect(gain);
      src.start(0, this.ambPos % this.ambBuffer.duration);
      this.ambPos += duration;
    }

    if (this.musicOrder.length) {
      const gain = ctx.createGain();
      const base = this.volume * this.scene.musicGain;
      gain.gain.value = base;
      gain.connect(duck);
      // shortcut: un realce cerca del final del bloque (60 s) se corta en la unión; nadie lo notará en un capítulo
      for (const e of events) if (e.type === 'stinger') boostMusic(gain.gain, base, e.at);
      let at = 0;
      while (at < duration - 1e-6) {
        const track = await this.currentMusic();
        const piece = Math.min(track.duration - this.musicOffset, duration - at);
        const src = ctx.createBufferSource();
        src.buffer = track;
        src.connect(gain);
        src.start(at, this.musicOffset, piece);
        at += piece;
        this.musicOffset += piece;
        if (this.musicOffset >= track.duration - 1e-6) {
          this.musicBuffer = null; // Libera el tema terminado: solo uno decodificado a la vez
          this.musicIdx++;
        }
      }
    }

    const rendered = await ctx.startRendering();
    const left = rendered.getChannelData(0);
    const right = rendered.getChannelData(1);
    const out = Buffer.alloc(frames * 4);
    for (let i = 0; i < frames; i++) {
      out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(left[i] * 32767))), i * 4);
      out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(right[i] * 32767))), i * 4 + 2);
    }
    return out;
  }
}

function getLineCh(text, charIndex) {
  const lines = text.slice(0, charIndex).split('\n');
  const line = lines.length - 1;
  const ch = lines[lines.length - 1].length;
  return { line, ch };
}

function parseSentences(fullText, lang = 'es') {
  if (!fullText) return [];

  // Omitir cabecera YAML Frontmatter
  const fmMatch = fullText.match(/^---[\s\S]*?---\n*/);
  const fmOffset = fmMatch ? fmMatch[0].length : 0;
  // URLs a espacios del mismo largo antes de segmentar: sus "?" y "." partirían la frase, y las posiciones no se desplazan
  const urlless = fullText.slice(fmOffset).replace(/https?:\/\/[^\s)>\]]+/g, (url) => ' '.repeat(url.length));
  // Los comentarios %%…%% no se leen; sus marcas de efecto se asignan abajo a la frase que las contiene o a la siguiente
  const { text: bodyText, marks } = stripComments(urlless);
  const autoOff = marks.some((m) => m.id === 'no');
  const bounds = [];

  const segmenter = new Intl.Segmenter(lang, { granularity: 'sentence' });
  const rawSegments = Array.from(segmenter.segment(bodyText));

  const sentences = [];
  let prevEnd = 0;
  for (const s of rawSegments) {
    const rawSeg = s.segment;
    const leadingWsMatch = rawSeg.match(/^\s+/);
    const leadingWs = leadingWsMatch ? leadingWsMatch[0].length : 0;
    const trailingWsMatch = rawSeg.match(/\s+$/);
    const trailingWs = trailingWsMatch ? trailingWsMatch[0].length : 0;

    const trimmedSeg = rawSeg.trim();
    if (!trimmedSeg) continue;

    const segmentStart = fmOffset + s.index + leadingWs;
    const segmentEnd = fmOffset + s.index + rawSeg.length - trailingWs;

    // Limpieza de formato markdown para síntesis auditiva pura
    let clean = trimmedSeg
      .replace(/```[\s\S]*?```/g, '')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^>\s*\[![A-Za-z0-9_-]+\]\s*/gm, '')
      .replace(/\[![A-Za-z0-9_-]+\]/g, '')
      .replace(/^[A-Za-z0-9_-]+\]/g, '')
      .replace(/[*_~`]/g, '')
      .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/!\[\[[^\]]*\]\]/g, '')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/^>\s*/gm, '')
      .replace(/^[-*+]\s+/gm, '')
      // Celdas de tabla separadas por pausas; la fila |---| queda sin letras y se descarta abajo
      .replace(/\s*\|\s*/g, ', ')
      .replace(/\s+/g, ' ')
      .replace(/^[,\s]+|[,\s]+$/g, '')
      .replace(/(,\s*)+,/g, ',')
      .trim();

    // Comprobar que tenga al menos un caracter alfanumérico
    if (clean.length > 0 && /[a-zA-Z0-9\u00C0-\u017F]/.test(clean)) {
      // Línea en blanco antes de esta frase: la anterior cerró un párrafo
      if (sentences.length > 0 && /\n\s*\n/.test(fullText.slice(prevEnd, segmentStart))) {
        sentences[sentences.length - 1].paragraphEnd = true;
      }
      prevEnd = segmentEnd;
      const from = getLineCh(fullText, segmentStart);
      const to = getLineCh(fullText, segmentEnd);
      const heading = trimmedSeg.match(/^(#{1,6})\s/);
      const auto = autoOff ? null : sfxCue(clean, lang);
      sentences.push({
        raw: trimmedSeg,
        clean,
        from,
        to,
        snippet: clean.slice(0, 35),
        heading: heading ? heading[1].length : 0,
        cues: auto ? [auto] : []
      });
      bounds.push([segmentStart - fmOffset, segmentEnd - fmOffset]);
    }
  }

  // Marca dentro de una frase: en su posición; en su propia línea: al empezar la frase siguiente
  for (const mark of marks) {
    if (mark.id === 'no') continue;
    const i = bounds.findIndex(([, end]) => end > mark.index);
    if (i < 0) continue;
    const [start, end] = bounds[i];
    const ratio = mark.index > start ? (mark.index - start) / (end - start) : 0;
    // Con una marca, el efecto automático de esa frase sobra
    sentences[i].cues = sentences[i].cues.filter((c) => !c.auto).concat({ id: mark.id, ratio });
  }

  // Capítulos: el nivel de título que se repite (como en la exportación); ahí suena el realce
  const level = chapterLevel(sentences.filter((s) => s.heading).map((s) => ({ level: s.heading })));
  for (const s of sentences) s.chapter = !!s.heading && s.heading === level;

  return sentences;
}

function findSentenceIndexAtCursor(cursor, sentences) {
  if (!cursor || !sentences || sentences.length === 0) return 0;

  for (let i = 0; i < sentences.length; i++) {
    const st = sentences[i];
    const afterFrom = (cursor.line > st.from.line) || (cursor.line === st.from.line && cursor.ch >= st.from.ch);
    const beforeTo = (cursor.line < st.to.line) || (cursor.line === st.to.line && cursor.ch <= st.to.ch);
    if (afterFrom && beforeTo) {
      return i;
    }
  }

  for (let i = 0; i < sentences.length; i++) {
    if (sentences[i].from.line >= cursor.line) {
      return i;
    }
  }

  return 0;
}

function findSentenceIndexByText(query, sentences) {
  if (!query || !sentences || sentences.length === 0) return -1;
  const cleanQuery = query.toLowerCase().replace(/\s+/g, ' ').trim();
  if (cleanQuery.length < 3) return -1;

  for (let i = 0; i < sentences.length; i++) {
    const sClean = sentences[i].clean.toLowerCase();
    if (sClean.includes(cleanQuery) || cleanQuery.includes(sClean.slice(0, 20))) {
      return i;
    }
  }
  return -1;
}

class VocalisTTSPlugin extends Plugin {
  async onload() {
    await this.loadSettings();
    this.ensureDefaultPaths();

    this.sessionId = 0;
    this.currentAudio = null;
    this.currentBlobUrl = null;
    this.currentFile = null;
    this.sentences = [];
    this.currentIndex = 0;
    this.isPlaying = false;
    this.isPaused = false;
    this.currentAudioIndex = -1;
    this.piper = null;
    this.audioCache = new Map(); // índice de frase → { audio, blobUrl }
    this.synthFailed = new Set();
    this.synthFailures = 0;
    this.synthBusy = false;
    this.synthGeneration = 0;
    this.synthWaiters = [];
    this.hlSentence = null;
    this.hlNeedsScroll = false;
    this.hlViewKey = null;
    this.hlRange = null;
    this.hlBlock = null;
    this.hlRetries = 0;
    this.hlRetryTimer = null;
    this.sessionLang = this.settings.language;
    this.playerEl = null;

    this.statusBarItem = this.addStatusBarItem();
    this.updateStatusBar(t('panelStatusReady'));

    this.registerView(VIEW_TYPE_PLAYER, (leaf) => new VocalisPlayerView(leaf, this));

    // Re-aplicar teleprompter si el usuario cambia entre Modo Edición y Modo Lectura o enfoca otra nota
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        if (this.isPlaying && this.sentences && this.sentences[this.currentIndex]) {
          this.applyTeleprompter(this.sentences[this.currentIndex]);
        }
      })
    );

    this.registerEditorExtension(editHighlightField);
    // Alternar lectura/edición no dispara ningún evento útil y Obsidian descarta secciones al desplazarse
    this.registerInterval(window.setInterval(() => {
      if (this.isPlaying) this.renderHighlight();
    }, WATCH_INTERVAL_MS));

    // La memoria de lectura y el fondo elegido se indexan por ruta: seguir renombrados y limpiar borrados
    const perNote = () => [this.settings.progress, this.settings.sceneByNote, this.settings.profileByNote];
    this.registerEvent(
      this.app.vault.on("rename", async (file, oldPath) => {
        let changed = false;
        for (const map of perNote()) {
          if (map[oldPath] === undefined) continue;
          map[file.path] = map[oldPath];
          delete map[oldPath];
          changed = true;
        }
        if (!changed) return;
        await this.saveSettings();
        this.updatePlayerUI();
      })
    );
    this.registerEvent(
      this.app.vault.on("delete", async (file) => {
        let changed = false;
        for (const map of perNote()) {
          if (map[file.path] === undefined) continue;
          delete map[file.path];
          changed = true;
        }
        if (!changed) return;
        await this.saveSettings();
        this.updatePlayerUI();
      })
    );

    this.ambience = new AmbiencePlayer();
    this.exportJob = null;
    this.cleanExportLeftovers();

    // Exportar audio: los comandos, el botón del panel y el clic derecho usan las mismas funciones
    const exportCommand = (id, name, icon, run) => this.addCommand({
      id, name, icon,
      checkCallback: (checking) => {
        const view = this.getTargetMarkdownView();
        if (!view || !view.file) return false;
        if (!checking) run(view.file);
        return true;
      }
    });
    exportCommand("export-current-chapter", t('cmdExportCurrent'), "download", (file) => this.exportCurrentChapter(file));
    exportCommand("export-chapters", t('cmdExportChapters'), "list-checks", (file) => this.openExportModal(file));
    exportCommand("export-whole-note", t('cmdExportNote'), "file-audio", (file) => this.exportWholeNote(file));
    this.addCommand({ id: "cancel-export", name: t('cmdExportCancel'), checkCallback: (checking) => {
      if (!this.exportJob) return false;
      if (!checking) this.cancelExport();
      return true;
    } });
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (!(file instanceof TFile) || file.extension !== 'md') return;
        menu.addItem((item) => item.setTitle(t('menuExportAudio')).setIcon("download").onClick(() => this.openExportModal(file)));
      })
    );

    // Comando unificado: Reproducir / Pausar / Reanudar (Funciona en Edición y Lectura)
    this.addCommand({
      id: "play-pause-speech",
      name: t('cmdPlayPause'),
      icon: "volume-2",
      checkCallback: (checking) => {
        const targetView = this.getTargetMarkdownView();
        if (!targetView) return false;
        if (!checking) {
          this.handleUniversalPlayCommand(targetView);
        }
        return true;
      }
    });

    this.addCommand({
      id: "open-player-panel",
      name: t('cmdOpenPanel'),
      icon: "headphones",
      callback: () => this.activatePlayerView()
    });

    // Comando: Detener (Alt + D)
    this.addCommand({
      id: "stop-speech",
      name: t('cmdStop'),
      icon: "square",
      callback: () => {
        this.stopPlayback();
      }
    });

    // Comando: Siguiente frase
    this.addCommand({
      id: "next-sentence",
      name: t('cmdNextSentence'),
      icon: "skip-forward",
      callback: async () => {
        await this.skipSentence(1);
      }
    });

    // Comando: Frase anterior
    this.addCommand({
      id: "prev-sentence",
      name: t('cmdPrevSentence'),
      icon: "skip-back",
      callback: async () => {
        await this.skipSentence(-1);
      }
    });

    // Comando: Reiniciar nota
    this.addCommand({
      id: "restart-reading",
      name: t('cmdRestart'),
      icon: "rotate-ccw",
      callback: async () => {
        await this.restartNote();
      }
    });

    // Menú contextual en el editor
    this.registerEvent(
      this.app.workspace.on("editor-menu", (menu, editor, view) => {
        menu.addItem((item) => {
          item
            .setTitle(t('cmdListenFromHere'))
            .setIcon("volume-2")
            .onClick(async () => {
              await this.startReadingSession(view, true);
            });
        });
      })
    );

    // Icono Ribbon (barra lateral izquierda)
    this.addRibbonIcon("volume-2", t('cmdRibbonTitle'), async () => {
      const targetView = this.getTargetMarkdownView();
      if (targetView) {
        await this.handleUniversalPlayCommand(targetView);
      } else {
        new Notice(t('noticeOpenNoteToListen'));
      }
    });

    this.addSettingTab(new VocalisSettingTab(this.app, this));
  }

  ensureDefaultPaths() {
    // manifest.dir es relativo al vault (".obsidian/plugins/vocalis-tts"): hay que anteponer la ruta del vault
    const adapter = this.app.vault.adapter;
    const vaultBase = adapter && typeof adapter.getBasePath === 'function' ? adapter.getBasePath() : '';
    const pluginBaseDir = vaultBase && this.manifest.dir ? path.join(vaultBase, this.manifest.dir) : '';
    if (!pluginBaseDir) return;

    const localExe = path.join(pluginBaseDir, 'piper', 'piper.exe');
    if ((!this.settings.piperExe || !fs.existsSync(this.settings.piperExe)) && fs.existsSync(localExe)) {
      this.settings.piperExe = localExe;
    }

    const localModels = path.join(pluginBaseDir, 'piper', 'models');
    if ((!this.settings.modelsDir || !fs.existsSync(this.settings.modelsDir)) && fs.existsSync(localModels)) {
      this.settings.modelsDir = localModels;
    }
  }

  // Vista de la nota que se está leyendo; si no hay lectura, la última nota usada.
  // No se usa getActiveViewOfType: al hacer clic en el panel lateral, la hoja activa deja de ser la nota.
  getTargetMarkdownView() {
    if (this.currentFile) {
      for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
        if (leaf.view instanceof MarkdownView && leaf.view.file && leaf.view.file.path === this.currentFile.path) {
          return leaf.view;
        }
      }
    }
    const active = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (active) return active;
    const recent = this.app.workspace.getMostRecentLeaf();
    return recent && recent.view instanceof MarkdownView ? recent.view : null;
  }

  async activatePlayerView() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_PLAYER)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      if (!leaf) return;
      await leaf.setViewState({ type: VIEW_TYPE_PLAYER, active: false });
    }
    workspace.revealLeaf(leaf);
  }

  // Motor y al menos una voz en disco
  isEngineReady() {
    return !!this.settings.piperExe && fs.existsSync(this.settings.piperExe) && Object.keys(VOICE_DEFINITIONS).some((k) => this.isVoiceInstalled(k));
  }

  // Solo lee la marca local del instalador, sin red. Sin marca (instalación manual o anterior a 1.5.0) no avisa
  isEngineUpdateAvailable() {
    if (!this.settings.piperExe) return false;
    try {
      const mark = JSON.parse(fs.readFileSync(path.join(path.dirname(this.settings.piperExe), 'vocalis-engine.json'), 'utf8'));
      return mark.bundle !== ENGINE_BUNDLE;
    } catch (e) {
      return false;
    }
  }

  // Sin reiniciar Obsidian: el instalador pudo terminar con el plugin ya cargado
  checkEngine() {
    this.ensureDefaultPaths();
    const ready = this.isEngineReady();
    this.updatePlayerUI();
    return ready;
  }

  isVoiceInstalled(key) {
    const def = VOICE_DEFINITIONS[key];
    return !!def && !!this.settings.modelsDir && fs.existsSync(path.join(this.settings.modelsDir, def.modelFile));
  }

  // Voz elegida para el idioma; si su modelo no está en disco, la primera instalada del mismo idioma
  getVoiceFor(lang) {
    const chosen = this.settings.voiceByLang[lang];
    if (this.isVoiceInstalled(chosen)) return chosen;
    return Object.keys(VOICE_DEFINITIONS).find((k) => VOICE_DEFINITIONS[k].lang === lang && this.isVoiceInstalled(k)) || null;
  }

  getNoteLanguage(file) {
    const cache = file ? this.app.metadataCache.getFileCache(file) : null;
    const fmLang = cache && cache.frontmatter && cache.frontmatter.lang;
    const code = typeof fmLang === 'string' ? fmLang.trim().slice(0, 2).toLowerCase() : '';
    return LANGUAGES[code] ? code : this.settings.language;
  }

  updateStatusBar(text) {
    if (this.statusBarItem) {
      this.statusBarItem.setText(`Vocalis: ${text}`);
    }
  }

  async handleUniversalPlayCommand(view) {
    if (this.isPlaying && !this.isPaused) {
      this.pausePlayback();
      return;
    }

    if (this.isPlaying && this.isPaused) {
      this.resumePlayback();
      return;
    }

    await this.startReadingSession(view, false);
  }

  async startReadingSession(view, forceCursor) {
    this.stopPlayback();

    if (!this.checkEngine()) {
      await this.activatePlayerView();
      return;
    }

    const file = view.file;
    if (!file) {
      new Notice(t('noticeNoActiveNote'));
      return;
    }

    this.currentFile = file;

    // Obtener texto completo compatible con Modo Edición y Modo Lectura
    const text = (typeof view.getViewData === 'function')
      ? view.getViewData()
      : (view.editor ? view.editor.getValue() : await this.app.vault.read(file));

    this.sessionLang = this.getNoteLanguage(file);
    this.fallbackNoticed = false;
    this.sentences = parseSentences(text, this.sessionLang);
    if (this.sentences.length === 0) {
      new Notice(t('noticeNoReadableText'));
      return;
    }

    this.sessionId++;
    const currentSession = this.sessionId;

    // 1. Comprobar si el usuario seleccionó texto activamente (en Edición o en Lectura)
    let selectedText = "";
    const mode = view.getMode ? view.getMode() : 'source';

    if (mode === 'preview') {
      const winSel = window.getSelection();
      if (winSel) selectedText = winSel.toString().trim();
    } else if (view.editor) {
      selectedText = view.editor.getSelection().trim();
    }

    let targetIndex = 0;
    let startedFromSelection = false;

    if (selectedText.length >= 3) {
      const matchIdx = findSentenceIndexByText(selectedText, this.sentences);
      if (matchIdx !== -1) {
        targetIndex = matchIdx;
        startedFromSelection = true;
      }
    }

    if (!startedFromSelection) {
      if (forceCursor && view.editor) {
        const cursor = view.editor.getCursor();
        targetIndex = findSentenceIndexAtCursor(cursor, this.sentences);
      } else {
        // Comprobar memoria persistente para este fichero específico
        const saved = this.settings.progress[file.path];
        if (saved && typeof saved.index === 'number' && saved.index > 0 && saved.index < this.sentences.length) {
          targetIndex = saved.index;
        }
      }
    }

    this.currentIndex = targetIndex;
    this.isPlaying = true;
    this.isPaused = false;
    this.cueState = {}; // Pausa mínima entre efectos automáticos: empieza de cero en cada lectura
    this.startAmbience();

    await this.activatePlayerView();
    this.updatePlayerUI();
    await this.playCurrentSentence(currentSession);
  }

  isSessionLive(session) {
    return session === this.sessionId && this.isPlaying && !this.isPaused;
  }

  advanceAfterFailure() {
    if (this.currentIndex + 1 >= this.sentences.length) {
      this.finishReading();
    } else {
      this.skipSentence(1);
    }
  }

  async playCurrentSentence(session) {
    if (!this.isSessionLive(session)) return;

    if (this.currentIndex >= this.sentences.length) {
      this.finishReading();
      return;
    }

    const index = this.currentIndex;
    const currentSt = this.sentences[index];

    // 1. Guardar progreso de esta nota específica (sin esperar: el disco no debe retrasar la frase)
    const percent = Math.round(((index + 1) / this.sentences.length) * 100);
    if (this.currentFile) {
      this.settings.progress[this.currentFile.path] = {
        index,
        total: this.sentences.length,
        percent: percent,
        timestamp: Date.now(),
        snippet: currentSt.snippet
      };
      this.saveSettings();
    }

    // 2. Actualizar interfaz
    this.updatePlayerUI();

    // 3. Determinar voz
    const voiceKey = this.getVoiceFor(this.sessionLang);
    if (!voiceKey) {
      new Notice(t('noticeNoVoicesInFolder', { lang: LANGUAGES[this.sessionLang] }));
      this.stopPlayback();
      return;
    }
    if (voiceKey !== this.settings.voiceByLang[this.sessionLang] && !this.fallbackNoticed) {
      this.fallbackNoticed = true;
      new Notice(t('noticeVoiceFallback', { voice: t(VOICE_DEFINITIONS[voiceKey].nameKey) }));
    }

    // 4. Esperar el audio de la cola; nunca se sintetiza la misma frase dos veces
    this.pruneAudioCache();
    this.pumpSynthesis();
    while (!this.audioCache.has(index) && !this.synthFailed.has(index)) {
      await new Promise((resolve) => this.synthWaiters.push(resolve));
      // index distinto: otra llamada ya reprodujo esta frase (pausar y reanudar durante la espera)
      if (!this.isSessionLive(session) || index !== this.currentIndex) return;
      this.pumpSynthesis();
    }
    if (!this.isSessionLive(session)) return;

    if (this.synthFailed.has(index)) {
      if (this.synthFailures >= MAX_SYNTH_FAILURES) {
        new Notice(t('noticePiperFailed'));
        this.stopPlayback();
        return;
      }
      this.advanceAfterFailure();
      return;
    }

    const item = this.audioCache.get(index);
    this.audioCache.delete(index);

    this.releaseCurrentAudio();
    this.currentBlobUrl = item.blobUrl;
    this.currentAudio = item.audio;
    this.currentAudioIndex = index;
    this.currentAudio.preservesPitch = true;
    this.currentAudio.playbackRate = this.settings.playbackSpeed || 1.0;

    this.currentAudio.onended = async () => {
      if (!this.isSessionLive(session)) return;

      if (this.currentIndex + 1 >= this.sentences.length) {
        this.finishReading();
        return;
      }

      this.currentIndex++;
      await this.playCurrentSentence(session);
    };

    this.currentAudio.onerror = () => {
      if (session !== this.sessionId || !this.isPlaying) return;
      this.advanceAfterFailure();
    };

    // Pausa ajena al plugin (teclas multimedia, el sistema): reflejarla para no quedar «leyendo» en silencio
    const audio = this.currentAudio;
    audio.onpause = () => {
      if (audio === this.currentAudio && !audio.ended && this.isPlaying && !this.isPaused) this.pausePlayback();
    };

    // Antes de play(): una pausa al arrancar lo interrumpe, y la frase debe quedar marcada igual
    this.applyTeleprompter(currentSt);

    try {
      await this.currentAudio.play();
      this.scheduleCinema(currentSt, audio);
      this.updateStatusBar(t('panelStatusSentence', { current: this.currentIndex + 1, total: this.sentences.length, speed: this.settings.playbackSpeed }));
      this.pumpSynthesis();
    } catch (err) {
      // AbortError: una pausa interrumpió play(); no es un fallo y no debe saltar la frase
      if (err && err.name === 'AbortError') return;
      console.error("Error al iniciar reproducción:", err);
      if (this.isSessionLive(session)) this.advanceAfterFailure();
    }
  }

  releaseCurrentAudio() {
    if (this.currentAudio) {
      this.currentAudio.onended = null;
      this.currentAudio.onerror = null;
      this.currentAudio.onpause = null;
      try {
        this.currentAudio.pause();
        this.currentAudio.src = "";
      } catch (e) {}
      this.currentAudio = null;
    }
    this.currentAudioIndex = -1;
    if (this.currentBlobUrl) {
      try { URL.revokeObjectURL(this.currentBlobUrl); } catch (e) {}
      this.currentBlobUrl = null;
    }
  }

  wakeSynthWaiters() {
    const waiters = this.synthWaiters;
    this.synthWaiters = [];
    for (const resolve of waiters) resolve();
  }

  // Cola en serie: la frase actual y las LOOKAHEAD siguientes, de a una
  async pumpSynthesis() {
    if (this.synthBusy) return;
    this.synthBusy = true;
    const generation = this.synthGeneration;
    try {
      while (this.isPlaying && generation === this.synthGeneration) {
        const index = this.nextIndexToSynthesize();
        if (index === -1) break;
        await this.synthesizeSentence(index, generation);
        this.wakeSynthWaiters();
      }
    } finally {
      this.synthBusy = false;
    }
    // La caché se vació mientras se esperaba: atender a la generación nueva
    if (this.isPlaying && generation !== this.synthGeneration) this.pumpSynthesis();
  }

  nextIndexToSynthesize() {
    const last = Math.min(this.sentences.length - 1, this.currentIndex + LOOKAHEAD);
    for (let i = this.currentIndex; i <= last; i++) {
      if (!this.audioCache.has(i) && !this.synthFailed.has(i) && i !== this.currentAudioIndex) return i;
    }
    return -1;
  }

  pruneAudioCache() {
    const last = this.currentIndex + LOOKAHEAD;
    for (const [index, item] of this.audioCache.entries()) {
      if (index < this.currentIndex || index > last) {
        try { URL.revokeObjectURL(item.blobUrl); } catch (e) {}
        this.audioCache.delete(index);
      }
    }
  }

  async synthesizeSentence(index, generation) {
    const voiceKey = this.getVoiceFor(this.sessionLang);
    if (!voiceKey) {
      this.synthFailed.add(index);
      return;
    }
    const voice = VOICE_DEFINITIONS[voiceKey];
    const modelPath = path.join(this.settings.modelsDir, voice.modelFile);
    const sentence = this.sentences[index];
    const tempWav = path.join(os.tmpdir(), `vocalis_${Date.now()}_${process.pid}_${index}.wav`);

    try {
      if (!this.piper || this.piper.dead || this.piper.modelPath !== modelPath) {
        if (this.piper) this.piper.kill();
        this.piper = new PiperProcess(this.settings.piperExe, modelPath);
      }
      const request = { text: sentence.clean, output_file: tempWav };
      if (voice.speaker !== undefined) request.speaker_id = voice.speaker;
      await this.piper.synth(request);
      const wav = await readCompleteWav(tempWav);
      if (generation !== this.synthGeneration) return;

      const pause = sentence.paragraphEnd ? this.settings.paragraphPauseMs : this.settings.sentencePauseMs;
      const blobUrl = URL.createObjectURL(new Blob([trimWav(wav, pause)], { type: 'audio/wav' }));
      const audio = new Audio(blobUrl);
      audio.preload = 'auto'; // Decodificado antes de su turno para que play() sea inmediato
      this.audioCache.set(index, { audio, blobUrl });
      this.synthFailures = 0;
    } catch (err) {
      if (generation !== this.synthGeneration) return;
      console.error("Vocalis: error de síntesis:", err);
      this.synthFailed.add(index);
      this.synthFailures++;
    } finally {
      removeTemp(tempWav);
    }
  }

  clearAudioCache() {
    this.synthGeneration++;
    if (this.piper) {
      this.piper.kill();
      this.piper = null;
    }
    for (const item of this.audioCache.values()) {
      try { URL.revokeObjectURL(item.blobUrl); } catch (e) {}
    }
    this.audioCache.clear();
    this.synthFailed.clear();
    this.synthFailures = 0;
    this.wakeSynthWaiters();
  }

  // --- TELEPROMPTER UNIVERSAL (EDICIÓN Y LECTURA) ---
  // Frase nueva: siempre se desplaza hasta ella
  applyTeleprompter(sentence) {
    if (!sentence) return;
    this.hlSentence = sentence;
    this.hlNeedsScroll = true;
    this.hlRange = null;
    this.hlRetries = 0;
    this.renderHighlight();
  }

  // Idempotente: lo llaman la frase nueva, el cambio de hoja, el vigilante y los reintentos
  renderHighlight() {
    const sentence = this.hlSentence;
    if (!sentence || !this.isPlaying) return;
    const view = this.getTargetMarkdownView();
    if (!view || !this.currentFile || !view.file || view.file.path !== this.currentFile.path) return;

    const mode = view.getMode ? view.getMode() : 'source';
    const viewKey = `${mode}|${view.leaf ? view.leaf.id : ''}`;
    if (viewKey !== this.hlViewKey) {
      this.clearHighlights();
      this.hlViewKey = viewKey;
      this.hlNeedsScroll = true;
      this.hlRetries = 0;
    }

    // En una pestaña oculta no se puede medir ni desplazar: queda pendiente para cuando vuelva
    if (view.contentEl.clientHeight === 0) return;

    if (mode === 'preview') {
      this.highlightInReadingMode(view, sentence);
    } else if (view.editor) {
      this.highlightInEditMode(view, sentence);
    }
  }

  highlightInEditMode(view, sentence) {
    const editor = view.editor;
    const cm = editor.cm;
    if (!cm || !sentence.from || !sentence.to) return;
    const current = cm.state.field(editHighlightField, false);
    if (!current) return;
    if (current.size > 0 && !this.hlNeedsScroll) return;

    try {
      const length = cm.state.doc.length;
      const from = Math.min(editor.posToOffset(sentence.from), length);
      const to = Math.min(editor.posToOffset(sentence.to), length);
      if (from >= to) return;
      const effects = [setEditHighlight.of({ from, to })];
      if (this.hlNeedsScroll) effects.push(EditorView.scrollIntoView(from, { y: 'center' }));
      cm.dispatch({ effects });
      this.hlNeedsScroll = false;
    } catch (e) {
      console.error("Vocalis: error al resaltar:", e);
    }
  }

  highlightInReadingMode(view, sentence) {
    const preview = view.previewMode;
    if (!preview || !preview.containerEl) return;
    if (this.hlRange && this.hlRange.startContainer.isConnected && !this.hlNeedsScroll) return;

    const scope = this.findPreviewScope(preview, sentence);
    const range = scope.rendered ? this.findSentenceRange(scope.elements, sentence.clean) : null;

    if (range) {
      this.showReadingHighlight(range);
      if (this.hlNeedsScroll) this.scrollPreviewTo(preview, range.getBoundingClientRect());
      this.hlNeedsScroll = false;
      return;
    }

    // Sección sin renderizar: el modo lectura solo mantiene en el DOM lo cercano a la pantalla
    if (this.hlNeedsScroll && !scope.rendered && typeof preview.applyScroll === 'function') {
      preview.applyScroll(sentence.from.line);
    }
    if (this.hlRetries < RETRY_MAX) {
      this.hlRetries++;
      window.clearTimeout(this.hlRetryTimer);
      this.hlRetryTimer = window.setTimeout(() => this.renderHighlight(), RETRY_MS);
    } else if (scope.rendered && scope.elements[0]) {
      // Texto que no se puede ubicar (p. ej. una imagen o una transclusión): se marca el bloque
      this.showBlockHighlight(scope.elements[0]);
      if (this.hlNeedsScroll) this.scrollPreviewTo(preview, scope.elements[0].getBoundingClientRect());
      this.hlNeedsScroll = false;
    }
  }

  // Limita la búsqueda a la sección de la frase, para no resaltar otra igual más arriba.
  // renderer.sections es API privada: sin ella se busca en todo lo renderizado.
  findPreviewScope(preview, sentence) {
    const sections = preview.renderer && preview.renderer.sections;
    if (Array.isArray(sections)) {
      // lines 0: la cabecera con el título. Una sección fuera de pantalla conserva su texto pero queda desconectada del DOM
      const matches = sections.filter((sec) => sec.lines > 0 && sec.el && sec.start && sec.end && sec.start.line <= sentence.to.line && sec.end.line >= sentence.from.line);
      if (matches.length > 0) {
        return { rendered: matches.every((sec) => sec.el.isConnected), elements: matches.map((sec) => sec.el) };
      }
    }
    return { rendered: true, elements: Array.from(preview.containerEl.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6, blockquote, tr, div.callout-content')) };
  }

  findSentenceRange(elements, text) {
    for (const element of elements) {
      const range = this.createRangeInElement(element, text);
      if (range) return range;
    }
    return null;
  }

  createRangeInElement(element, searchText) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    let joined = '';
    let node;
    while ((node = walker.nextNode())) {
      nodes.push({ node, start: joined.length });
      joined += node.textContent;
    }
    const match = matchAlnum(joined, searchText);
    if (!match) return null;

    const locate = (offset) => {
      let i = nodes.length - 1;
      while (i > 0 && nodes[i].start > offset) i--;
      return { node: nodes[i].node, offset: offset - nodes[i].start };
    };
    const start = locate(match[0]);
    const end = locate(match[1] - 1);
    const range = document.createRange();
    range.setStart(start.node, start.offset);
    range.setEnd(end.node, end.offset + 1);
    return range;
  }

  showReadingHighlight(range) {
    this.clearBlockHighlight();
    this.hlRange = range;
    if (window.CSS && CSS.highlights && typeof Highlight === 'function') {
      CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(range));
    } else {
      const parent = range.commonAncestorContainer;
      this.showBlockHighlight(parent.nodeType === Node.TEXT_NODE ? parent.parentElement : parent);
    }
  }

  showBlockHighlight(element) {
    this.clearBlockHighlight();
    if (window.CSS && CSS.highlights) CSS.highlights.delete(HIGHLIGHT_NAME);
    this.hlBlock = element;
    element.classList.add('vocalis-teleprompter-highlight');
  }

  clearBlockHighlight() {
    if (this.hlBlock) this.hlBlock.classList.remove('vocalis-teleprompter-highlight');
    this.hlBlock = null;
  }

  scrollPreviewTo(preview, rect) {
    const scroller = preview.containerEl.closest('.markdown-preview-view') || preview.containerEl.querySelector('.markdown-preview-view') || preview.containerEl;
    const box = scroller.getBoundingClientRect();
    const delta = rect.top + rect.height / 2 - (box.top + box.height / 2);
    if (Math.abs(delta) < 5) return;
    // Lejos, instantáneo: el scroll suave a gran distancia se interrumpe cuando Obsidian renderiza secciones
    // Con la ventana oculta el scroll suave no se anima: también instantáneo
    scroller.scrollBy({ top: delta, behavior: Math.abs(delta) > box.height || document.hidden ? 'auto' : 'smooth' });
  }

  clearHighlights() {
    window.clearTimeout(this.hlRetryTimer);
    this.hlRange = null;
    this.clearBlockHighlight();
    if (window.CSS && CSS.highlights) CSS.highlights.delete(HIGHLIGHT_NAME);
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const cm = leaf.view && leaf.view.editor && leaf.view.editor.cm;
      const current = cm && cm.state.field(editHighlightField, false);
      if (current && current.size > 0) cm.dispatch({ effects: setEditHighlight.of(null) });
    }
  }

  pausePlayback() {
    this.isPaused = true;
    if (this.currentAudio) {
      this.currentAudio.pause();
    }
    this.ambience.pause();
    this.updateStatusBar(t('panelStatusPaused'));
    this.updatePlayerUI();
  }

  resumePlayback() {
    this.isPaused = false;
    // Si se pausó mientras se sintetizaba, la frase actual aún no tiene audio
    if (this.currentAudio && this.currentAudioIndex === this.currentIndex) {
      // AbortError: otra pausa interrumpió este play()
      this.currentAudio.play().catch((err) => { if (err.name !== 'AbortError') console.error(err); });
    } else {
      this.playCurrentSentence(this.sessionId);
    }
    // Retoma el fondo, o pone el que se eligió durante la pausa
    this.startAmbience();
    this.updateStatusBar(t('panelStatusSentence', { current: this.currentIndex + 1, total: this.sentences.length, speed: this.settings.playbackSpeed }));
    this.updatePlayerUI();
  }

  stopPlayback() {
    this.sessionId++;
    this.isPlaying = false;
    this.isPaused = false;

    this.clearAudioCache();
    this.releaseCurrentAudio();
    if (this.ambience) this.ambience.stop();

    this.hlSentence = null;
    this.hlViewKey = null;
    this.clearHighlights();
    this.updatePlayerUI();
    this.updateStatusBar(t('panelStatusReady'));
  }

  async skipSentence(direction) {
    if (!this.sentences || this.sentences.length === 0) return;

    const nextIndex = this.currentIndex + direction;
    if (nextIndex >= this.sentences.length) {
      this.finishReading();
      return;
    }

    this.releaseCurrentAudio();
    this.ambience.cancelScheduled(); // Los efectos de la frase que se deja no deben sonar sobre la nueva

    this.sessionId++;
    const currentSession = this.sessionId;
    this.currentIndex = Math.max(0, nextIndex);
    this.isPlaying = true;
    this.isPaused = false;

    await this.playCurrentSentence(currentSession);
  }

  async restartNote() {
    this.currentIndex = 0;
    if (this.currentFile) {
      this.settings.progress[this.currentFile.path] = {
        index: 0,
        total: this.sentences.length,
        percent: 0,
        timestamp: Date.now(),
        snippet: this.sentences[0] ? this.sentences[0].snippet : ""
      };
      await this.saveSettings();
    }
    await this.skipSentence(0);
  }

  currentLang() {
    return this.isPlaying ? this.sessionLang : this.settings.language;
  }

  async cycleVoice() {
    // Solo voces del idioma en uso que estén en disco
    const lang = this.currentLang();
    const keys = Object.keys(VOICE_DEFINITIONS).filter((k) => VOICE_DEFINITIONS[k].lang === lang && this.isVoiceInstalled(k));
    if (keys.length === 0) {
      new Notice(t('noticeNoVoicesInstalled', { lang: LANGUAGES[lang] }));
      return;
    }
    const nextKey = keys[(keys.indexOf(this.getVoiceFor(lang)) + 1) % keys.length];

    this.settings.voiceByLang[lang] = nextKey;
    await this.saveSettings();

    this.clearAudioCache();

    this.updatePlayerUI();

    if (this.isPlaying && !this.isPaused) {
      await this.skipSentence(0);
    }
  }

  async cycleSpeed() {
    let nextIdx = SPEED_OPTIONS.indexOf(this.settings.playbackSpeed) + 1;
    if (nextIdx >= SPEED_OPTIONS.length) nextIdx = 0;

    this.settings.playbackSpeed = SPEED_OPTIONS[nextIdx];
    await this.saveSettings();

    // Actualización inmediata en tiempo real del audio que está sonando
    if (this.currentAudio) {
      this.currentAudio.playbackRate = this.settings.playbackSpeed;
    }

    this.updatePlayerUI();
  }

  finishReading() {
    this.stopPlayback();
    if (this.currentFile) {
      // Reiniciar progreso al 0% para la siguiente sesión
      this.settings.progress[this.currentFile.path] = {
        index: 0,
        total: this.sentences.length,
        percent: 100,
        timestamp: Date.now()
      };
      this.saveSettings();
    }
  }

  // --- FONDO SONORO: escenas ---
  pluginDir() {
    const adapter = this.app.vault.adapter;
    const base = adapter && typeof adapter.getBasePath === 'function' ? adapter.getBasePath() : '';
    return base && this.manifest.dir ? path.join(base, this.manifest.dir) : '';
  }

  vaultPath(relative) {
    const adapter = this.app.vault.adapter;
    return path.join(typeof adapter.getBasePath === 'function' ? adapter.getBasePath() : '', relative);
  }

  ambienceDir() {
    const dir = this.pluginDir();
    return dir ? path.join(dir, 'ambience') : '';
  }

  // scenes.json del paquete que instala vocalis-setup.cmd; se relee cada pocos segundos por si el instalador corrió con Obsidian abierto
  readAmbiencePack() {
    if (this.packCache && Date.now() - this.packCache.at < 5000) return this.packCache.pack;
    let pack = null;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(this.ambienceDir(), 'scenes.json'), 'utf8'));
      if (data && Array.isArray(data.scenes)) pack = data;
    } catch (e) {}
    this.packCache = { at: Date.now(), pack };
    return pack;
  }

  isAmbiencePackInstalled() {
    return !!this.readAmbiencePack();
  }

  localName(name) {
    if (typeof name === 'string') return name;
    return (name && (name[UI_LANG] || name.en || name.es)) || '?';
  }

  userSoundFiles() {
    const folder = (this.settings.userSoundsFolder || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!folder) return [];
    return this.app.vault.getFiles()
      .filter((f) => f.path.startsWith(folder + '/') && AUDIO_EXTENSIONS.includes(f.extension.toLowerCase()))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  // Escenas elegibles: [{ key, name, kind: 'pack' | 'custom' | 'user' }]
  listScenes() {
    const pack = this.readAmbiencePack();
    const scenes = [];
    if (pack) for (const s of pack.scenes) scenes.push({ key: `pack:${s.id}`, name: this.localName(s.name), kind: 'pack' });
    for (const s of this.settings.customScenes) scenes.push({ key: `custom:${s.id}`, name: s.name || '?', kind: 'custom' });
    for (const f of this.userSoundFiles()) scenes.push({ key: `user:${f.path}`, name: f.basename, kind: 'user' });
    return scenes;
  }

  // Capas para el mezclador de Ajustes: [{ id, name }]
  listAmbienceLayers() {
    const pack = this.readAmbiencePack();
    return pack && pack.ambience ? Object.entries(pack.ambience).map(([id, a]) => ({ id: `pack:${id}`, name: this.localName(a.name) })) : [];
  }

  listMusicLayers() {
    const pack = this.readAmbiencePack();
    const layers = pack && pack.music ? Object.entries(pack.music).map(([id, m]) => ({ id: `pack:${id}`, name: this.localName(m.name) })) : [];
    for (const f of this.userSoundFiles()) layers.push({ id: `user:${f.path}`, name: f.basename });
    return layers;
  }

  ambienceFile(id, pack) {
    if (!id || !id.startsWith('pack:') || !pack || !pack.ambience) return null;
    const entry = pack.ambience[id.slice(5)];
    const file = entry && path.join(this.ambienceDir(), entry.file);
    return file && fs.existsSync(file) ? file : null;
  }

  musicFiles(id, pack) {
    if (!id) return [];
    if (id.startsWith('user:')) {
      const file = this.vaultPath(id.slice(5));
      return fs.existsSync(file) ? [file] : [];
    }
    const entry = id.startsWith('pack:') && pack && pack.music && pack.music[id.slice(5)];
    if (!entry || !Array.isArray(entry.files)) return [];
    return entry.files.map((f) => path.join(this.ambienceDir(), f)).filter((f) => fs.existsSync(f));
  }

  // Clave de escena → rutas listas para AmbiencePlayer, o null si no hay nada que sonar
  resolveScene(key) {
    if (!key || key === 'off') return null;
    const pack = this.readAmbiencePack();
    const sep = key.indexOf(':');
    const kind = key.slice(0, sep);
    const id = key.slice(sep + 1);
    let def = null;
    if (kind === 'pack') {
      const s = pack && pack.scenes.find((x) => x.id === id);
      if (s) def = { ambience: s.ambience ? `pack:${s.ambience}` : null, music: s.music ? `pack:${s.music}` : null, ambienceGain: s.ambienceGain, musicGain: s.musicGain };
    } else if (kind === 'custom') {
      def = this.settings.customScenes.find((x) => x.id === id) || null;
    } else if (kind === 'user') {
      def = { ambience: null, music: key };
    }
    if (!def) return null;
    const ambience = this.ambienceFile(def.ambience, pack);
    const music = this.musicFiles(def.music, pack);
    if (!ambience && music.length === 0) return null;
    const gain = (v) => (typeof v === 'number' && v >= 0 ? v : 1);
    const scene = { key, ambience, ambienceGain: gain(def.ambienceGain), music, musicGain: gain(def.musicGain) };
    // Firma del contenido: si el mezclador cambia capas o volúmenes, el reproductor la recarga aunque la clave sea la misma
    scene.sig = JSON.stringify([ambience, scene.ambienceGain, music, scene.musicGain]);
    return scene;
  }

  // Prioridad: lo elegido en el panel para la nota > frontmatter vocalis-fondo > regla de carpeta > escena del perfil >
  // predeterminado
  sceneKeyFor(file, profile = this.profileOf(this.profileKeyFor(file))) {
    const scenes = this.listScenes();
    const exists = (key) => key === 'off' || scenes.some((s) => s.key === key);
    if (file) {
      const chosen = this.settings.sceneByNote[file.path];
      if (chosen && exists(chosen)) return chosen;
      const cache = this.app.metadataCache.getFileCache(file);
      const fm = cache && cache.frontmatter && cache.frontmatter['vocalis-fondo'];
      if (typeof fm === 'string' && fm.trim()) {
        const wanted = normalizeName(fm);
        if (['off', 'apagado', 'ninguno', 'none'].includes(wanted)) return 'off';
        const match = scenes.find((s) => normalizeName(s.name) === wanted || normalizeName(s.key.slice(s.key.indexOf(':') + 1)) === wanted);
        if (match) return match.key;
      }
      // La regla más específica manda: con scene '' («la del perfil») tapa la escena de una carpeta padre
      const rule = this.folderRuleFor(file, (r) => (r.scene && exists(r.scene)) || PROFILE_KEYS.includes(r.profile));
      if (rule && rule.scene && exists(rule.scene)) return rule.scene;
      if (profile.scene && exists(profile.scene)) return profile.scene;
    }
    return exists(this.settings.sceneDefault) ? this.settings.sceneDefault : 'off';
  }

  sceneName(key) {
    const scene = key !== 'off' && this.listScenes().find((s) => s.key === key);
    return scene ? scene.name : t('sceneOff');
  }

  // Solo suena con la lectura en marcha. El perfil ajusta volumen y música de la escena
  startAmbience() {
    if (!this.isPlaying || this.isPaused) return;
    const profile = this.profileOf(this.profileKeyFor(this.currentFile));
    this.activeProfile = profile;
    const scene = this.profiledScene(this.resolveScene(this.sceneKeyFor(this.currentFile, profile)), profile);
    if (scene) this.ambience.play(scene, this.profileVolume(profile));
    else this.ambience.stop();
  }

  profileOf(key) {
    return PROFILES[key] || NO_PROFILE;
  }

  // El volumen del menú escala el del perfil: con el 20 % por defecto queda el del perfil
  profileVolume(profile) {
    return profile.volume ? profile.volume * (this.settings.sceneVolume / 0.2) : this.settings.sceneVolume;
  }

  profiledScene(scene, profile) {
    if (!scene || profile.music === 1) return scene;
    const out = Object.assign({}, scene, { musicGain: scene.musicGain * profile.music, music: profile.music > 0 ? scene.music : [] });
    if (!out.ambience && out.music.length === 0) return null;
    out.sig = JSON.stringify([out.ambience, out.ambienceGain, out.music, out.musicGain]);
    return out;
  }

  // Prioridad: panel para la nota > frontmatter vocalis-perfil > regla de carpeta > predeterminado
  profileKeyFor(file) {
    const valid = (key) => PROFILE_KEYS.includes(key);
    if (file) {
      const chosen = this.settings.profileByNote[file.path];
      if (valid(chosen)) return chosen;
      const cache = this.app.metadataCache.getFileCache(file);
      const fm = cache && cache.frontmatter && cache.frontmatter['vocalis-perfil'];
      if (typeof fm === 'string' && fm.trim()) {
        const match = profileFromName(fm);
        if (match) return match;
      }
      const rule = this.folderRuleFor(file, (r) => valid(r.profile));
      if (rule) return rule.profile;
    }
    return valid(this.settings.profileDefault) ? this.settings.profileDefault : 'none';
  }

  // Regla de carpeta más específica que cumpla accept. Carpeta escrita con \ o con / al inicio o al final: igual que en el vault
  folderRuleFor(file, accept) {
    const folderOf = (r) => String(r.folder || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    return this.settings.folderScenes
      .filter((r) => r && folderOf(r) && accept(r) && file.path.startsWith(folderOf(r) + '/'))
      .sort((a, b) => folderOf(b).length - folderOf(a).length)[0];
  }

  // Ruta de un efecto del paquete (una variante al azar), o null
  sfxFile(id) {
    const pack = this.readAmbiencePack();
    const files = pack && pack.sfx && pack.sfx[id];
    if (!Array.isArray(files) || files.length === 0) return null;
    const file = path.join(this.ambienceDir(), files[Math.floor(Math.random() * files.length)]);
    return fs.existsSync(file) ? file : null;
  }

  // Efectos, ducking y realce de la frase que empieza a sonar. Sin fondo activo no hace nada
  scheduleCinema(sentence, audio) {
    const ctx = this.ambience.ctx;
    if (!ctx || !this.ambience.key || !sentence || !Number.isFinite(audio.duration)) return;
    const pauseS = (sentence.paragraphEnd ? this.settings.paragraphPauseMs : this.settings.sentencePauseMs) / 1000;
    const speechS = Math.max(0, audio.duration - pauseS) / (audio.playbackRate || 1);
    const events = sentenceTimeline(sentence, speechS, this.activeProfile || NO_PROFILE, this.cueState || (this.cueState = {}), ctx.currentTime);
    if (!events.length) return;
    // Una marca %%sfx%% con un efecto que no existe se avisa una vez por lectura
    const marked = new Set((sentence.cues || []).filter((c) => !c.auto).map((c) => c.id));
    this.missingSfx = this.missingSfx || new Set();
    this.ambience.schedule(events, (id) => {
      const file = this.sfxFile(id);
      if (!file && marked.has(id) && !this.missingSfx.has(id)) {
        this.missingSfx.add(id);
        new Notice(t('noticeSfxMissing', { id }));
      }
      return file;
    });
  }

  sceneTargetFile() {
    if (this.currentFile) return this.currentFile;
    const view = this.getTargetMarkdownView();
    return view ? view.file : null;
  }

  showMenuBelow(menu, anchor) {
    const rect = anchor.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom + 4 });
  }

  openSceneMenu(anchor) {
    const file = this.sceneTargetFile();
    const current = this.sceneKeyFor(file);
    const currentProfile = this.profileKeyFor(file);
    const menu = new Menu();
    const heading = (text) => menu.addItem((item) => item.setTitle(text).setDisabled(true));
    heading(t('sceneMenuProfiles'));
    for (const key of PROFILE_KEYS) {
      menu.addItem((item) => item.setTitle(profileName(key)).setChecked(key === currentProfile).onClick(() => this.chooseProfile(file, key)));
    }
    menu.addSeparator();
    heading(t('sceneMenuScenes'));
    for (const scene of [{ key: 'off', name: t('sceneOff') }, ...this.listScenes()]) {
      menu.addItem((item) => item.setTitle(scene.name).setChecked(scene.key === current).onClick(() => this.chooseScene(file, scene.key)));
    }
    menu.addSeparator();
    for (const volume of SCENE_VOLUMES) {
      menu.addItem((item) => item
        .setTitle(t('sceneVolumeItem', { percent: Math.round(volume * 100) }))
        .setIcon('volume-1')
        .setChecked(this.settings.sceneVolume === volume)
        .onClick(() => this.setSceneVolume(volume)));
    }
    if (!this.isAmbiencePackInstalled() && process.platform === 'win32') {
      menu.addSeparator();
      menu.addItem((item) => item.setTitle(t('sceneGetPack')).setIcon('download').onClick(() => window.open(SETUP_URL)));
    }
    this.showMenuBelow(menu, anchor);
  }

  async chooseScene(file, key) {
    if (file) this.settings.sceneByNote[file.path] = key;
    else this.settings.sceneDefault = key;
    await this.saveSettings();
    this.startAmbience();
    this.updatePlayerUI();
  }

  // Un perfil con escena propia trae su sonido: si la nota tenía una escena elegida en el panel, deja de fijarla
  async chooseProfile(file, key) {
    if (file) {
      this.settings.profileByNote[file.path] = key;
      if (key !== 'none') delete this.settings.sceneByNote[file.path];
    } else {
      this.settings.profileDefault = key;
    }
    await this.saveSettings();
    this.startAmbience();
    this.updatePlayerUI();
  }

  async setSceneVolume(volume) {
    this.settings.sceneVolume = volume;
    await this.saveSettings();
    this.ambience.setVolume(this.profileVolume(this.activeProfile || NO_PROFILE));
    this.updatePlayerUI();
  }

  // --- EXPORTACIÓN DE AUDIO ---
  exportDir() {
    return this.settings.exportDir || defaultExportDir();
  }

  // Un .part solo queda si Obsidian se cerró a mitad de una exportación: no es audio válido
  async cleanExportLeftovers() {
    try {
      const root = this.exportDir();
      for (const dir of await fs.promises.readdir(root, { withFileTypes: true })) {
        if (!dir.isDirectory()) continue;
        for (const name of await fs.promises.readdir(path.join(root, dir.name))) {
          if (name.endsWith('.wav.part')) await fs.promises.unlink(path.join(root, dir.name, name)).catch(() => {});
        }
      }
    } catch (e) {}
  }

  async prepareExport(file) {
    const lang = this.getNoteLanguage(file);
    const sentences = parseSentences(await this.app.vault.cachedRead(file), lang);
    const cache = this.app.metadataCache.getFileCache(file);
    // metadataCache da la línea en position.start.line (base 0, como from.line de las frases)
    const headings = ((cache && cache.headings) || []).map((h) => ({ heading: h.heading, level: h.level, line: h.position.start.line }));
    return { file, lang, sentences, chapters: chapterRanges(headings, sentences) };
  }

  // Frase de referencia para «capítulo actual»: la que se está leyendo, el cursor o la memoria de la nota
  currentSentenceIndex(data) {
    const { file, sentences } = data;
    if (this.isPlaying && this.currentFile && this.currentFile.path === file.path) {
      const st = this.sentences[this.currentIndex];
      return st ? findSentenceIndexAtCursor(st.from, sentences) : 0;
    }
    const view = this.getTargetMarkdownView();
    if (view && view.file && view.file.path === file.path && view.getMode && view.getMode() === 'source' && view.editor) {
      return findSentenceIndexAtCursor(view.editor.getCursor(), sentences);
    }
    const saved = this.settings.progress[file.path];
    return saved && saved.index < sentences.length ? saved.index : 0;
  }

  exportTargetFile() {
    const file = this.sceneTargetFile();
    if (!file) new Notice(t('noticeOpenNoteToListen'));
    return file;
  }

  openExportMenu(anchor) {
    const file = this.exportTargetFile();
    if (!file) return;
    const menu = new Menu();
    menu.addItem((item) => item.setTitle(t('cmdExportCurrent')).setIcon('download').onClick(() => this.exportCurrentChapter(file)));
    menu.addItem((item) => item.setTitle(t('cmdExportChapters')).setIcon('list-checks').onClick(() => this.openExportModal(file)));
    menu.addItem((item) => item.setTitle(t('cmdExportNote')).setIcon('file-audio').onClick(() => this.exportWholeNote(file)));
    menu.addSeparator();
    menu.addItem((item) => item.setTitle(t('exportOpenFolder')).setIcon('folder-open').onClick(() => this.openFolder(this.exportDir())));
    this.showMenuBelow(menu, anchor);
  }

  openFolder(dir) {
    fs.promises.mkdir(dir, { recursive: true })
      .then(() => require('electron').shell.openPath(dir))
      .catch((e) => console.error('Vocalis: no se pudo abrir la carpeta', e));
  }

  async exportCurrentChapter(file) {
    const data = await this.prepareExport(file);
    if (data.sentences.length === 0) {
      new Notice(t('noticeNoReadableText'));
      return;
    }
    const index = currentChapterIndex(data.chapters, this.currentSentenceIndex(data));
    if (index < 0) {
      new Notice(t('exportNoChapter'));
      await this.runExport(data, [], true, this.settings.exportWithScene);
      return;
    }
    await this.runExport(data, [index], false, this.settings.exportWithScene);
  }

  async exportWholeNote(file) {
    const data = await this.prepareExport(file);
    if (data.sentences.length === 0) {
      new Notice(t('noticeNoReadableText'));
      return;
    }
    await this.runExport(data, [], true, this.settings.exportWithScene);
  }

  async openExportModal(file) {
    const data = await this.prepareExport(file);
    if (data.sentences.length === 0) {
      new Notice(t('noticeNoReadableText'));
      return;
    }
    const sceneKey = this.sceneKeyFor(file);
    const current = currentChapterIndex(data.chapters, this.currentSentenceIndex(data));
    new ExportModal(this.app, {
      noteName: file.basename,
      chapters: data.chapters.map((c) => ({ title: c.title, level: c.level, sentences: c.end - c.start })),
      preselected: current >= 0 ? [current] : [],
      withScene: this.settings.exportWithScene,
      sceneAvailable: !!this.resolveScene(sceneKey),
      sceneName: this.sceneName(sceneKey)
    }, ({ indices, wholeNote, withScene }) => this.runExport(data, indices, wholeNote, withScene)).open();
  }

  cancelExport() {
    const job = this.exportJob;
    if (!job) return;
    job.cancelled = true;
    for (const worker of job.workers) if (worker.proc) worker.proc.kill();
  }

  // Un archivo por capítulo en Documentos\Vocalis\<nota>\, escrito por partes en un .part que solo se renombra al terminar
  async runExport(data, indices, wholeNote, withScene) {
    if (this.exportJob) {
      new Notice(t('exportBusy'));
      return;
    }
    if (!this.checkEngine()) {
      new Notice(t('setupStillMissing'));
      return;
    }
    const voiceKey = this.getVoiceFor(data.lang);
    if (!voiceKey) {
      new Notice(t('noticeNoVoicesInFolder', { lang: LANGUAGES[data.lang] }));
      return;
    }
    const voice = VOICE_DEFINITIONS[voiceKey];
    const modelPath = path.join(this.settings.modelsDir, voice.modelFile);
    const profile = this.profileOf(this.profileKeyFor(data.file));
    const scene = withScene ? this.profiledScene(this.resolveScene(this.sceneKeyFor(data.file, profile)), profile) : null;
    const noteName = sanitizeFileName(data.file.basename);
    const outDir = path.join(this.exportDir(), noteName);
    const items = wholeNote
      ? [{ name: `${noteName}.wav`, start: 0, end: data.sentences.length }]
      : indices.slice().sort((a, b) => a - b).map((i) => ({
        name: `${String(i + 1).padStart(2, '0')} - ${sanitizeFileName(data.chapters[i].title)}.wav`,
        start: data.chapters[i].start,
        end: data.chapters[i].end
      }));
    if (items.length === 0) return;

    const job = {
      cancelled: false,
      workers: Array.from({ length: exportWorkerCount(this.settings.exportProfile) }, () => ({ proc: null })),
      done: 0,
      total: items.reduce((n, it) => n + it.end - it.start, 0),
      file: 0,
      files: items.length
    };
    this.exportJob = job;
    this.updateExportUI();
    let written = 0;
    let failed = false;
    try {
      await fs.promises.mkdir(outDir, { recursive: true });
      const mixer = scene ? new ExportMixer(scene, this.profileVolume(profile), profile, (id) => this.sfxFile(id)) : null;
      if (mixer) await mixer.init();
      for (const [n, item] of items.entries()) {
        if (job.cancelled) break;
        job.file = n + 1;
        if (mixer) mixer.resetItem();
        if (await this.exportItem(job, data.sentences, item, voice, modelPath, mixer, uniquePath(path.join(outDir, item.name)))) written++;
      }
      if (written > 0) await this.writePlaylist(outDir, noteName);
    } catch (e) {
      failed = true;
      console.error('Vocalis: error al exportar', e);
      new Notice(t('exportFailed', { error: e.message }));
    } finally {
      for (const worker of job.workers) if (worker.proc) worker.proc.kill();
      this.exportJob = null;
      this.updateExportUI();
    }
    if (job.cancelled) new Notice(t('exportCancelled'));
    else if (!failed && written > 0) this.notifyExportDone(outDir, written);
  }

  // Devuelve true si el archivo quedó completo; si no, borra el .part
  async exportItem(job, sentences, item, voice, modelPath, mixer, target) {
    const part = target + '.part';
    const handle = await fs.promises.open(part, 'w');
    let bytes = 0;
    let rate = 0;
    let failures = 0;
    let finished = false;
    let pending = [];
    let pendingMetas = []; // Frase, muestras y pausa de cada trozo: la línea de tiempo de efectos y ducking
    let pendingBytes = 0;
    const writeOut = async (buf) => {
      await handle.write(buf);
      bytes += buf.length;
    };
    // Con fondo se mezcla por bloques de ~60 s: memoria acotada en capítulos largos
    const flushMix = async () => {
      if (pendingBytes === 0) return;
      const block = Buffer.concat(pending);
      const metas = pendingMetas;
      pending = [];
      pendingMetas = [];
      pendingBytes = 0;
      await writeOut(await mixer.mix(block, rate, metas));
    };
    try {
      await handle.write(wavHeader(0, mixer ? MIX_RATE : 22050, mixer ? 2 : 1));
      const width = job.workers.length;
      for (let i = item.start; i < item.end && !job.cancelled; i += width) {
        const batch = [];
        for (let k = 0; k < width && i + k < item.end; k++) {
          batch.push(this.exportSentence(job, job.workers[k], sentences[i + k], voice, modelPath, i + k));
        }
        const results = await Promise.all(batch); // En orden: cada proceso sintetiza su frase del lote
        if (job.cancelled) break;
        for (const [k, pcm] of results.entries()) {
          job.done++;
          if (!pcm) {
            if (++failures >= MAX_SYNTH_FAILURES) throw new Error(t('noticePiperFailed'));
            continue;
          }
          failures = 0;
          rate = rate || pcm.rate;
          if (!mixer) {
            await writeOut(pcm.data);
            continue;
          }
          const sentence = sentences[i + k];
          pending.push(pcm.data);
          pendingMetas.push({
            sentence,
            samples: pcm.data.length >> 1,
            pauseS: (sentence.paragraphEnd ? this.settings.paragraphPauseMs : this.settings.sentencePauseMs) / 1000
          });
          pendingBytes += pcm.data.length;
          if (pendingBytes >= rate * 2 * 60) await flushMix();
        }
        this.updateExportUI();
      }
      if (job.cancelled) return false;
      if (mixer) await flushMix();
      if (job.cancelled) return false; // Cancelado durante la mezcla final
      await handle.write(wavHeader(bytes, mixer ? MIX_RATE : rate || 22050, mixer ? 2 : 1), 0, 44, 0);
      finished = true;
    } finally {
      await handle.close().catch(() => {});
      if (finished) await fs.promises.rename(part, target);
      else await fs.promises.unlink(part).catch(() => {});
    }
    return true;
  }

  async exportSentence(job, worker, sentence, voice, modelPath, index) {
    const tempWav = path.join(os.tmpdir(), `vocalis_export_${process.pid}_${Date.now()}_${index}.wav`);
    try {
      if (job.cancelled) return null;
      if (!worker.proc || worker.proc.dead) worker.proc = new PiperProcess(this.settings.piperExe, modelPath, true);
      const request = { text: sentence.clean, output_file: tempWav };
      if (voice.speaker !== undefined) request.speaker_id = voice.speaker;
      await worker.proc.synth(request);
      const pause = sentence.paragraphEnd ? this.settings.paragraphPauseMs : this.settings.sentencePauseMs;
      return wavPcm(trimWav(await readCompleteWav(tempWav), pause));
    } catch (e) {
      if (!job.cancelled) console.error('Vocalis: error de síntesis al exportar', e);
      return null;
    } finally {
      removeTemp(tempWav);
    }
  }

  // Lista en orden de todos los capítulos exportados de la nota (UTF-8: .m3u8 conserva ñ y acentos)
  async writePlaylist(outDir, noteName) {
    const names = (await fs.promises.readdir(outDir))
      .filter((n) => n.toLowerCase().endsWith('.wav'))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    await fs.promises.writeFile(path.join(outDir, `${noteName}.m3u8`), ['#EXTM3U', ...names].join('\n') + '\n', 'utf8');
  }

  notifyExportDone(dir, count) {
    const fragment = document.createDocumentFragment();
    fragment.append(t('exportDone', { count }) + ' ');
    const link = fragment.appendChild(document.createElement('a'));
    link.textContent = t('exportOpenFolder');
    link.href = '#';
    link.onclick = (e) => {
      e.preventDefault();
      this.openFolder(dir);
    };
    new Notice(fragment, 15000);
  }

  updateExportUI() {
    if (!this.exportEl) return;
    const job = this.exportJob;
    this.exportEl.toggle(!!job);
    if (!job) return;
    const percent = Math.floor((job.done / Math.max(1, job.total)) * 100);
    this.exportTextEl.setText(t('exportProgress', { current: job.file, total: job.files, percent }));
  }

  // --- REPRODUCTOR EN LA BARRA LATERAL DERECHA ---
  // Iconos Lucide nativos (setIcon) y clickable-icon: los temas pintan los <button> y los emojis se ven como cuadritos
  createIconButton(parent, icon, label, onClick, cls = "") {
    const btn = parent.createDiv({ cls: `clickable-icon vocalis-icon-btn ${cls}`.trim(), attr: { "aria-label": label } });
    setIcon(btn, icon);
    this.makePressable(btn, onClick);
    return btn;
  }

  // Un div que actúa como botón: clic, foco con Tab y Enter/Espacio
  makePressable(el, onClick) {
    el.setAttr("role", "button");
    el.setAttr("tabindex", "0");
    el.onclick = onClick;
    el.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onClick(e);
      }
    };
  }

  renderSetupGuide(parent) {
    this.setupEl = parent.createDiv({ cls: "vocalis-card vocalis-setup" });
    this.setupEl.createDiv({ cls: "vocalis-player-note-title vocalis-setup-title", text: t('setupTitle') });
    const supported = process.platform === 'win32';
    this.setupEl.createDiv({ cls: "vocalis-setup-text", text: t(supported ? 'setupSteps' : 'setupUnsupported') });
    if (!supported) return;
    const actions = this.setupEl.createDiv({ cls: "vocalis-chips" });
    const addAction = (label, onClick) => {
      const chip = actions.createDiv({ cls: "vocalis-chip", text: label });
      this.makePressable(chip, onClick);
    };
    addAction(t('setupDownload'), () => window.open(SETUP_URL));
    addAction(t('setupCheck'), () => {
      if (!this.checkEngine()) new Notice(t('setupStillMissing'));
    });
  }

  renderPlayer(container) {
    container.empty();
    this.playerEl = container.createDiv({ cls: "vocalis-panel" });
    this.renderSetupGuide(this.playerEl);
    const card = this.playerEl.createDiv({ cls: "vocalis-card" });
    this.playerCardEl = card;

    const header = card.createDiv({ cls: "vocalis-player-header" });
    const titles = header.createDiv({ cls: "vocalis-player-titles" });
    this.playerTitleEl = titles.createDiv({ cls: "vocalis-player-note-title" });
    this.playerSubtitleEl = titles.createDiv({ cls: "vocalis-player-subtitle" });
    this.stopBtnEl = this.createIconButton(header, "square", t('panelStopBtn'), () => this.stopPlayback());

    // Barra de progreso interactiva (Seek Bar)
    this.progressWrapEl = card.createDiv({ cls: "vocalis-progress-track" });
    this.progressBarEl = this.progressWrapEl.createDiv({ cls: "vocalis-progress-fill" });
    this.progressWrapEl.setAttr("aria-label", t('panelSeekTooltip'));
    this.progressWrapEl.onclick = (e) => {
      if (!this.isPlaying || !this.sentences || this.sentences.length === 0) return;
      const rect = this.progressWrapEl.getBoundingClientRect();
      const clickRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      this.currentIndex = Math.min(this.sentences.length - 1, Math.floor(clickRatio * this.sentences.length));
      this.skipSentence(0);
    };

    // Controles: reiniciar, anterior, play grande, siguiente
    const controls = card.createDiv({ cls: "vocalis-controls" });
    this.createIconButton(controls, "rotate-ccw", t('panelRestartBtn'), () => this.restartNote());
    this.createIconButton(controls, "skip-back", t('panelPrevBtn'), () => this.skipSentence(-1));
    this.playBtnEl = this.createIconButton(controls, "play", t('panelPlayPauseBtn'), () => {
      if (this.isPlaying) {
        if (this.isPaused) {
          this.resumePlayback();
        } else {
          this.pausePlayback();
        }
        return;
      }
      const targetView = this.getTargetMarkdownView();
      if (targetView) {
        this.startReadingSession(targetView, false);
      } else {
        new Notice(t('noticeOpenNoteToListen'));
      }
    }, "vocalis-play-btn");
    this.createIconButton(controls, "skip-forward", t('panelNextBtn'), () => this.skipSentence(1));

    // Cuadrícula 2×2 de botones iguales: lo que se oye arriba (voz, velocidad), los extras abajo (fondo, exportar)
    const chips = card.createDiv({ cls: "vocalis-chips vocalis-chips-grid" });
    const createChip = (icon, label, tooltip, onClick) => {
      const chip = chips.createDiv({ cls: "vocalis-chip", attr: { "aria-label": tooltip } });
      setIcon(chip.createSpan({ cls: "vocalis-chip-icon" }), icon);
      const body = chip.createDiv({ cls: "vocalis-chip-body" });
      body.createSpan({ cls: "vocalis-chip-label", text: label });
      this.makePressable(chip, () => onClick(chip));
      return body.createSpan({ cls: "vocalis-chip-text" });
    };
    this.voiceBtnEl = createChip("user", t('chipVoiceLabel'), t('panelVoiceChip'), () => this.cycleVoice());
    this.speedBtnEl = createChip("gauge", t('chipSpeedLabel'), t('panelSpeedChip'), () => this.cycleSpeed());
    this.sceneBtnEl = createChip("music", t('chipSceneLabel'), t('panelSceneChip'), (chip) => this.openSceneMenu(chip));
    createChip("download", t('chipExportLabel'), t('panelExportChip'), (chip) => this.openExportMenu(chip)).setText(t('chipExportValue'));

    // Exportación en curso, con su botón para cancelar
    this.exportEl = card.createDiv({ cls: "vocalis-export" });
    setIcon(this.exportEl.createSpan({ cls: "vocalis-export-icon" }), "download");
    this.exportTextEl = this.exportEl.createSpan({ cls: "vocalis-export-text" });
    this.createIconButton(this.exportEl, "x", t('cmdExportCancel'), () => this.cancelExport(), "vocalis-export-cancel");

    // Notas con lectura a medias
    this.playerEl.createDiv({ cls: "vocalis-section-title", text: t('panelContinueListening') });
    this.continueListEl = this.playerEl.createDiv({ cls: "vocalis-continue-list" });

    this.updatePlayerUI();
  }

  updatePlayerUI() {
    if (!this.playerEl) return;

    const ready = this.isEngineReady();
    this.setupEl.toggle(!ready);
    this.playerCardEl.toggle(ready);

    const active = this.isPlaying && this.currentFile;
    const total = this.sentences.length || 1;
    const current = Math.min(total, this.currentIndex + 1);
    const percent = Math.round((current / total) * 100);

    this.playerTitleEl.setText(active ? this.currentFile.basename : t('panelNoActiveReading'));
    this.playerSubtitleEl.setText(active ? t('panelProgressSubtitle', { current, total, percent }) : t('panelOpenNoteSubtitle'));
    this.stopBtnEl.toggle(!!active);
    this.progressWrapEl.toggle(!!active);
    this.progressBarEl.style.width = `${percent}%`;
    setIcon(this.playBtnEl, active && !this.isPaused ? "pause" : "play");

    const voiceKey = this.getVoiceFor(this.currentLang());
    this.voiceBtnEl.setText(voiceKey ? VOICE_DEFINITIONS[voiceKey].badge.replace(/^\S+\s/, "") : t('panelNoVoice', { lang: this.currentLang().toUpperCase() }));
    this.speedBtnEl.setText(`${this.settings.playbackSpeed}x`);
    const sceneFile = this.sceneTargetFile();
    const profileKey = this.profileKeyFor(sceneFile);
    const sceneLabel = this.sceneName(this.sceneKeyFor(sceneFile));
    this.sceneBtnEl.setText(profileKey === 'none' ? sceneLabel : t('sceneChipValue', { profile: profileName(profileKey), scene: sceneLabel }));
    this.updateExportUI();

    this.renderContinueList();
  }

  renderContinueList() {
    if (!this.continueListEl) return;
    this.continueListEl.empty();

    const entries = Object.entries(this.settings.progress)
      .filter(([p, st]) => st && st.index > 0 && st.percent < 100 && this.app.vault.getAbstractFileByPath(p) instanceof TFile)
      .sort((a, b) => (b[1].timestamp || 0) - (a[1].timestamp || 0))
      .slice(0, 8);

    if (entries.length === 0) {
      this.continueListEl.createDiv({ cls: "vocalis-continue-empty", text: t('panelNoPendingNotes') });
      return;
    }

    for (const [filePath, st] of entries) {
      const file = this.app.vault.getAbstractFileByPath(filePath);
      const isCurrent = this.isPlaying && this.currentFile && this.currentFile.path === filePath;
      // title y no aria-label: el tooltip de Obsidian chocaría con el de la ✕ anidada
      const item = this.continueListEl.createDiv({ cls: "vocalis-continue-item", attr: { title: t('panelContinueItemTitle', { path: filePath }) } });
      if (isCurrent) item.addClass("is-active");

      const row = item.createDiv({ cls: "vocalis-continue-row" });
      setIcon(row.createSpan({ cls: "vocalis-continue-icon" }), "file-text");
      row.createSpan({ cls: "vocalis-continue-name", text: file.basename });
      row.createSpan({ cls: "vocalis-continue-percent", text: `${st.percent} %` });
      // La nota en lectura no se borra: se volvería a guardar en la siguiente frase
      if (!isCurrent) {
        this.createIconButton(row, "x", t('panelRemoveProgress'), async (e) => {
          e.stopPropagation();
          delete this.settings.progress[filePath];
          await this.saveSettings();
          this.renderContinueList();
        }, "vocalis-continue-remove");
      }

      item.createDiv({ cls: "vocalis-continue-bar" }).createDiv({ cls: "vocalis-continue-bar-fill" }).style.width = `${st.percent}%`;

      // La ✕ llama a stopPropagation, así su clic o Enter no abre la nota
      this.makePressable(item, async () => {
        const leaf = this.app.workspace.getLeaf(false);
        await leaf.openFile(file);
        if (leaf.view instanceof MarkdownView) {
          await this.startReadingSession(leaf.view, false);
        }
      });
    }
  }

  onunload() {
    this.stopPlayback();
    this.ambience.release();
    this.cancelExport();
  }

  async loadSettings() {
    const data = (await this.loadData()) || {};
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
    this.settings.progress = Object.assign({}, data.progress);
    this.settings.voiceByLang = Object.assign({}, DEFAULT_SETTINGS.voiceByLang, data.voiceByLang);
    this.settings.sceneByNote = Object.assign({}, data.sceneByNote);
    this.settings.profileByNote = Object.assign({}, data.profileByNote);
    this.settings.folderScenes = Array.isArray(data.folderScenes) ? data.folderScenes : [];
    this.settings.customScenes = Array.isArray(data.customScenes) ? data.customScenes : [];
    // Migración desde 1.0.x: la voz única pasa a ser la voz de español
    if (data.selectedVoice && !data.voiceByLang && VOICE_DEFINITIONS[data.selectedVoice]) {
      this.settings.voiceByLang.es = data.selectedVoice;
    }
    delete this.settings.selectedVoice;
    delete this.settings.sentenceSilence; // Desde 1.3.0: sentencePauseMs y paragraphPauseMs
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }
}

// Cuadro para elegir qué capítulos exportar a audio
class ExportModal extends Modal {
  constructor(app, options, onSubmit) {
    super(app);
    this.options = options || {};
    this.onSubmit = onSubmit;
  }

  onOpen() {
    const {
      noteName = '',
      chapters = [],
      preselected = [],
      withScene: initialWithScene = false,
      sceneAvailable = false,
      sceneName = ''
    } = this.options;

    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass('vocalis-export-modal');

    contentEl.createEl('h2', { text: t('exportModalTitle', { note: noteName }) });

    const hasChapters = chapters.length > 0;
    const selected = new Set(preselected.filter((i) => i >= 0 && i < chapters.length));
    let wholeNote = !hasChapters;
    let withScene = sceneAvailable ? Boolean(initialWithScene) : false;

    const listEl = contentEl.createDiv({ cls: 'vocalis-export-list' });
    const checkboxes = [];

    if (!hasChapters) {
      listEl.createDiv({ cls: 'vocalis-export-empty', text: t('exportModalNoChapters') });
    } else {
      const minLevel = Math.min(...chapters.map((c) => c.level));
      chapters.forEach((chapter, index) => {
        const row = listEl.createEl('label', { cls: 'vocalis-export-row' });
        row.style.setProperty('--vocalis-indent', String(Math.max(0, chapter.level - minLevel)));

        const checkbox = row.createEl('input', { type: 'checkbox' });
        checkbox.checked = selected.has(index);
        checkbox.addEventListener('change', () => {
          if (checkbox.checked) selected.add(index);
          else selected.delete(index);
          updateUI();
        });
        checkboxes.push(checkbox);

        row.createSpan({ cls: 'vocalis-export-row-title', text: chapter.title });
        row.createSpan({
          cls: 'vocalis-export-row-count',
          text: t('exportModalSentences', { count: chapter.sentences })
        });
      });
    }

    let selectAllBtn = null;
    if (hasChapters) {
      new Setting(contentEl).addButton((btn) => {
        selectAllBtn = btn;
        btn.onClick(() => {
          const allSelected = selected.size === chapters.length;
          selected.clear();
          if (!allSelected) {
            for (let i = 0; i < chapters.length; i++) selected.add(i);
          }
          checkboxes.forEach((cb, i) => {
            cb.checked = selected.has(i);
          });
          updateUI();
        });
      });
    }

    new Setting(contentEl)
      .setName(t('exportModalWholeNote'))
      .addToggle((toggle) => {
        toggle.setValue(wholeNote);
        if (!hasChapters) toggle.setDisabled(true);
        toggle.onChange((val) => {
          wholeNote = val;
          updateUI();
        });
      });

    const sceneSetting = new Setting(contentEl)
      .setName(t('exportModalWithScene', { scene: sceneName }));
    if (!sceneAvailable) {
      sceneSetting.setDesc(t('exportModalNoScene'));
    }
    sceneSetting.addToggle((toggle) => {
      toggle.setValue(withScene);
      if (!sceneAvailable) toggle.setDisabled(true);
      toggle.onChange((val) => {
        withScene = val;
      });
    });

    let submitBtn = null;
    new Setting(contentEl)
      .addButton((btn) => btn
        .setButtonText(t('exportModalCancel'))
        .onClick(() => this.close()))
      .addButton((btn) => {
        submitBtn = btn;
        btn
          .setButtonText(t('exportModalSubmit'))
          .setCta()
          .onClick(() => {
            const indices = wholeNote ? [] : Array.from(selected).sort((a, b) => a - b);
            if (typeof this.onSubmit === 'function') {
              this.onSubmit({ indices, wholeNote, withScene });
            }
            this.close();
          });
      });

    const updateUI = () => {
      listEl.toggleClass('is-disabled', wholeNote);
      for (const cb of checkboxes) cb.disabled = wholeNote;
      if (selectAllBtn) {
        selectAllBtn.setButtonText(
          selected.size === chapters.length ? t('exportModalSelectNone') : t('exportModalSelectAll')
        );
        selectAllBtn.setDisabled(wholeNote);
      }
      if (submitBtn) {
        submitBtn.setDisabled(!wholeNote && selected.size === 0);
      }
    };

    updateUI();

    if (checkboxes.length > 0 && !wholeNote) {
      const initialFocus = checkboxes.find((cb) => cb.checked) || checkboxes[0];
      initialFocus.focus();
    }
  }

  onClose() {
    this.contentEl.empty();
  }
}

// Sección «Fondo sonoro» de Ajustes
function renderAmbienceSettings(containerEl, plugin) {
  const wrap = containerEl.createDiv({ cls: 'vocalis-scene-settings' });

  const applyChange = async () => {
    await plugin.saveSettings();
    plugin.startAmbience();
    plugin.updatePlayerUI();
  };

  const render = () => {
    wrap.empty();
    wrap.createEl('h3', { text: t('settingsSceneTitle') });

    if (plugin.isAmbiencePackInstalled()) {
      const pack = plugin.readAmbiencePack();
      const version = (pack && pack.version) || '';
      new Setting(wrap)
        .setName(t('settingsScenePackReady', { version }))
        .addButton((btn) =>
          btn
            .setButtonText(t('settingsSceneCreditsBtn'))
            .onClick(() => require('electron').shell.openPath(path.join(plugin.ambienceDir(), 'CREDITS.md')))
        );
      if (!pack.sfx && process.platform === 'win32') {
        new Setting(wrap)
          .setDesc(t('settingsPackOutdated'))
          .addButton((btn) => btn.setButtonText(t('setupDownload')).onClick(() => window.open(SETUP_URL)));
      }
    } else if (process.platform === 'win32') {
      new Setting(wrap)
        .setName(t('settingsScenePackMissing'))
        .addButton((btn) =>
          btn
            .setButtonText(t('setupDownload'))
            .setCta()
            .onClick(() => window.open(SETUP_URL))
        );
    }

    new Setting(wrap)
      .setName(t('settingsProfileName'))
      .setDesc(t('settingsProfileDesc'))
      .addDropdown((dropdown) => {
        for (const k of PROFILE_KEYS) {
          dropdown.addOption(k, profileName(k));
        }
        dropdown.setValue(plugin.settings.profileDefault || 'none');
        dropdown.onChange(async (val) => {
          plugin.settings.profileDefault = val;
          await applyChange();
        });
      });

    wrap.createEl('p', { cls: 'setting-item-description', text: t('settingsSfxHint') });

    const scenes = plugin.listScenes();
    const ambienceLayers = plugin.listAmbienceLayers();
    const musicLayers = plugin.listMusicLayers();

    new Setting(wrap)
      .setName(t('settingsSceneDefaultName'))
      .setDesc(t('settingsSceneDefaultDesc'))
      .addDropdown((dropdown) => {
        dropdown.addOption('off', t('sceneOff'));
        for (const s of scenes) dropdown.addOption(s.key, s.name);
        dropdown.setValue(plugin.settings.sceneDefault || 'off');
        dropdown.onChange(async (val) => {
          plugin.settings.sceneDefault = val;
          await applyChange();
        });
      });

    new Setting(wrap)
      .setName(t('settingsSceneVolumeName'))
      .setDesc(t('settingsSceneVolumeDesc'))
      .addDropdown((dropdown) => {
        for (const v of SCENE_VOLUMES) {
          dropdown.addOption(String(v), `${Math.round(v * 100)} %`);
        }
        dropdown.setValue(String(plugin.settings.sceneVolume));
        dropdown.onChange(async (val) => {
          const v = parseFloat(val);
          plugin.settings.sceneVolume = v;
          plugin.ambience.setVolume(v);
          await applyChange();
        });
      });

    new Setting(wrap)
      .setName(t('settingsSceneFolderName'))
      .setDesc(t('settingsSceneFolderDesc'))
      .addText((text) => {
        text
          .setValue(plugin.settings.userSoundsFolder || '')
          .onChange(async (val) => {
            plugin.settings.userSoundsFolder = val.trim();
            await applyChange();
          });
      });

    new Setting(wrap)
      .setName(t('settingsSceneRulesName'))
      .setDesc(t('settingsSceneRulesDesc'))
      .addButton((btn) =>
        btn
          .setButtonText(t('settingsSceneRuleAdd'))
          .onClick(async () => {
            plugin.settings.folderScenes.push({ folder: '', scene: '', profile: '' });
            await applyChange();
            render();
          })
      );

    for (let i = 0; i < plugin.settings.folderScenes.length; i++) {
      const rule = plugin.settings.folderScenes[i];
      const rowEl = wrap.createDiv({ cls: 'vocalis-scene-rule' });
      new Setting(rowEl)
        .addText((text) => {
          text
            .setPlaceholder(t('settingsSceneRuleFolderPlaceholder'))
            .setValue(rule.folder || '')
            .onChange(async (val) => {
              rule.folder = val.trim();
              await applyChange();
            });
        })
        .addDropdown((dropdown) => {
          dropdown.addOption('', t('sceneFromProfile'));
          dropdown.addOption('off', t('sceneOff'));
          for (const s of scenes) dropdown.addOption(s.key, s.name);
          dropdown.setValue(rule.scene || '');
          dropdown.onChange(async (val) => {
            rule.scene = val;
            await applyChange();
          });
        })
        .addDropdown((dropdown) => {
          dropdown.addOption('', t('settingsProfileKeep'));
          for (const k of PROFILE_KEYS) {
            dropdown.addOption(k, profileName(k));
          }
          dropdown.setValue(rule.profile || '');
          dropdown.onChange(async (val) => {
            rule.profile = val;
            await applyChange();
          });
        })
        .addExtraButton((btn) =>
          btn
            .setIcon('trash')
            .setTooltip(t('settingsSceneRuleRemove'))
            .onClick(async () => {
              plugin.settings.folderScenes.splice(i, 1);
              await applyChange();
              render();
            })
        );
    }

    new Setting(wrap)
      .setName(t('settingsSceneMixerName'))
      .setDesc(t('settingsSceneMixerDesc'))
      .addButton((btn) =>
        btn
          .setButtonText(t('settingsSceneMixerAdd'))
          .onClick(async () => {
            plugin.settings.customScenes.push({
              id: Date.now().toString(36),
              name: '',
              ambience: null,
              music: null,
              ambienceGain: 1,
              musicGain: 1
            });
            await applyChange();
            render();
          })
      );

    for (let i = 0; i < plugin.settings.customScenes.length; i++) {
      const custom = plugin.settings.customScenes[i];
      const rowEl = wrap.createDiv({ cls: 'vocalis-scene-mixer-row' });

      new Setting(rowEl)
        .addText((text) => {
          text
            .setPlaceholder(t('settingsSceneMixerNamePlaceholder'))
            .setValue(custom.name || '')
            .onChange(async (val) => {
              custom.name = val;
              await applyChange();
            });
        })
        .addExtraButton((btn) =>
          btn
            .setIcon('trash')
            .setTooltip(t('settingsSceneMixerRemove'))
            .onClick(async () => {
              plugin.settings.customScenes.splice(i, 1);
              await applyChange();
              render();
            })
        );

      new Setting(rowEl)
        .setName(t('settingsSceneMixerAmbience'))
        .addDropdown((dropdown) => {
          dropdown.addOption('', t('settingsSceneMixerNone'));
          for (const layer of ambienceLayers) dropdown.addOption(layer.id, layer.name);
          dropdown.setValue(custom.ambience || '');
          dropdown.onChange(async (val) => {
            custom.ambience = val || null;
            await applyChange();
          });
        });

      new Setting(rowEl)
        .setName(t('settingsSceneMixerMusic'))
        .addDropdown((dropdown) => {
          dropdown.addOption('', t('settingsSceneMixerNone'));
          for (const layer of musicLayers) dropdown.addOption(layer.id, layer.name);
          dropdown.setValue(custom.music || '');
          dropdown.onChange(async (val) => {
            custom.music = val || null;
            await applyChange();
          });
        });

      new Setting(rowEl)
        .setName(t('settingsSceneMixerAmbienceGain'))
        .addSlider((slider) => {
          slider
            .setLimits(0, 1.5, 0.05)
            .setValue(typeof custom.ambienceGain === 'number' ? custom.ambienceGain : 1)
            .setDynamicTooltip()
            .onChange(async (val) => {
              custom.ambienceGain = val;
              await applyChange();
            });
        });

      new Setting(rowEl)
        .setName(t('settingsSceneMixerMusicGain'))
        .addSlider((slider) => {
          slider
            .setLimits(0, 1.5, 0.05)
            .setValue(typeof custom.musicGain === 'number' ? custom.musicGain : 1)
            .setDynamicTooltip()
            .onChange(async (val) => {
              custom.musicGain = val;
              await applyChange();
            });
        });
    }

    wrap.createEl('p', {
      cls: 'setting-item-description',
      text: t('settingsSceneFrontmatterHint')
    });
  };

  render();
}

class VocalisSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: t('settingsTitle') });

    const engineReady = this.plugin.checkEngine();
    const engineUpdate = engineReady && this.plugin.isEngineUpdateAvailable();
    const engineSetting = new Setting(containerEl)
      .setName(t('settingsEngineName'))
      .setDesc(engineUpdate ? t('settingsEngineUpdate') : engineReady ? t('settingsEngineReady') : t(process.platform === 'win32' ? 'setupSteps' : 'setupUnsupported'));
    if ((!engineReady || engineUpdate) && process.platform === 'win32') {
      engineSetting
        .addButton((btn) => btn.setButtonText(t('setupDownload')).setCta().onClick(() => window.open(SETUP_URL)))
        .addButton((btn) => btn.setButtonText(t('setupCheck')).onClick(() => this.display()));
    }

    const lang = this.plugin.settings.language;

    new Setting(containerEl)
      .setName(t('settingsLangName'))
      .setDesc(t('settingsLangDesc'))
      .addDropdown((dropdown) => {
        for (const [code, label] of Object.entries(LANGUAGES)) {
          dropdown.addOption(code, label);
        }
        dropdown.setValue(lang);
        dropdown.onChange(async (val) => {
          this.plugin.settings.language = val;
          await this.plugin.saveSettings();
          this.plugin.updatePlayerUI();
          this.display();
        });
      });

    new Setting(containerEl)
      .setName(t('settingsVoiceName', { lang: LANGUAGES[lang] }))
      .setDesc(t('settingsVoiceDesc'))
      .addDropdown((dropdown) => {
        for (const [key, val] of Object.entries(VOICE_DEFINITIONS)) {
          if (val.lang !== lang) continue;
          dropdown.addOption(key, this.plugin.isVoiceInstalled(key) ? t(val.nameKey) : t('settingsVoiceNotInstalled', { name: t(val.nameKey) }));
        }
        dropdown.setValue(this.plugin.settings.voiceByLang[lang]);
        dropdown.onChange(async (val) => {
          this.plugin.settings.voiceByLang[lang] = val;
          await this.plugin.saveSettings();
          this.plugin.clearAudioCache();
          this.plugin.updatePlayerUI();
        });
      });

    new Setting(containerEl)
      .setName(t('settingsSpeedName'))
      .setDesc(t('settingsSpeedDesc'))
      .addDropdown((dropdown) => {
        for (const spd of SPEED_OPTIONS) {
          dropdown.addOption(String(spd), `${spd}x`);
        }
        dropdown.setValue(String(this.plugin.settings.playbackSpeed));
        dropdown.onChange(async (val) => {
          this.plugin.settings.playbackSpeed = parseFloat(val);
          if (this.plugin.currentAudio) {
            this.plugin.currentAudio.playbackRate = this.plugin.settings.playbackSpeed;
          }
          await this.plugin.saveSettings();
          this.plugin.updatePlayerUI();
        });
      });

    new Setting(containerEl)
      .setName(t('settingsPiperExeName'))
      .setDesc(t('settingsPiperExeDesc'))
      .addText((text) => {
        text
          .setPlaceholder(t('settingsPiperExePlaceholder'))
          .setValue(this.plugin.settings.piperExe || "")
          .onChange(async (val) => {
            this.plugin.settings.piperExe = val.trim();
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName(t('settingsModelsDirName'))
      .setDesc(t('settingsModelsDirDesc'))
      .addText((text) => {
        text
          .setPlaceholder(t('settingsModelsDirPlaceholder'))
          .setValue(this.plugin.settings.modelsDir || "")
          .onChange(async (val) => {
            this.plugin.settings.modelsDir = val.trim();
            await this.plugin.saveSettings();
          });
      });

    const addPauseSetting = (nameKey, descKey, settingKey) => {
      new Setting(containerEl)
        .setName(t(nameKey))
        .setDesc(t(descKey))
        .addText((text) => {
          text
            .setPlaceholder(String(DEFAULT_SETTINGS[settingKey]))
            .setValue(String(this.plugin.settings[settingKey]))
            .onChange(async (val) => {
              const num = parseInt(val, 10);
              if (num >= 0) {
                this.plugin.settings[settingKey] = num;
                await this.plugin.saveSettings();
              }
            });
        });
    };
    addPauseSetting('settingsSentencePauseName', 'settingsSentencePauseDesc', 'sentencePauseMs');
    addPauseSetting('settingsParagraphPauseName', 'settingsParagraphPauseDesc', 'paragraphPauseMs');

    new Setting(containerEl)
      .setName(t('settingsClearHistoryName'))
      .setDesc(t('settingsClearHistoryDesc'))
      .addButton((btn) => {
        btn
          .setButtonText(t('settingsClearHistoryBtn'))
          .setWarning()
          .onClick(async () => {
            this.plugin.settings.progress = {};
            await this.plugin.saveSettings();
            new Notice(t('noticeProgressCleared'));
          });
      });

    renderAmbienceSettings(containerEl, this.plugin);

    containerEl.createEl("h3", { text: t('settingsExportTitle') });
    new Setting(containerEl)
      .setName(t('settingsExportDirName'))
      .setDesc(t('settingsExportDirDesc'))
      .addText((text) => text
        .setPlaceholder(defaultExportDir())
        .setValue(this.plugin.settings.exportDir)
        .onChange(async (val) => {
          this.plugin.settings.exportDir = val.trim();
          await this.plugin.saveSettings();
        }))
      .addExtraButton((btn) => btn.setIcon("folder-open").setTooltip(t('exportOpenFolder')).onClick(() => this.plugin.openFolder(this.plugin.exportDir())));
    new Setting(containerEl)
      .setName(t('settingsExportProfileName'))
      .setDesc(t('settingsExportProfileDesc', { count: exportWorkerCount('auto') }))
      .addDropdown((dropdown) => dropdown
        .addOption('auto', t('settingsExportProfileAuto'))
        .addOption('eco', t('settingsExportProfileEco'))
        .addOption('max', t('settingsExportProfileMax'))
        .setValue(this.plugin.settings.exportProfile)
        .onChange(async (val) => {
          this.plugin.settings.exportProfile = val;
          await this.plugin.saveSettings();
        }));
    new Setting(containerEl)
      .setName(t('settingsExportSceneName'))
      .setDesc(t('settingsExportSceneDesc'))
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.exportWithScene)
        .onChange(async (val) => {
          this.plugin.settings.exportWithScene = val;
          await this.plugin.saveSettings();
        }));

    // Sección de Créditos y Reconocimientos
    containerEl.createEl("h3", { text: t('settingsCreditsTitle') });
    const creditsP = containerEl.createEl("p", {
      text: t('settingsCreditsDesc')
    });
    creditsP.style.fontSize = "12.5px";
    creditsP.style.color = "var(--text-muted)";

    const creditsList = containerEl.createEl("ul");
    creditsList.style.fontSize = "12px";
    creditsList.style.color = "var(--text-muted)";

    for (const key of ['settingsCreditsPiper', 'settingsCreditsEspeak', 'settingsCreditsDatasets']) {
      creditsList.createEl("li", { text: t(key) });
    }
  }
}

class VocalisPlayerView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() {
    return VIEW_TYPE_PLAYER;
  }

  getDisplayText() {
    return "Vocalis TTS";
  }

  getIcon() {
    return "volume-2";
  }

  async onOpen() {
    this.plugin.renderPlayer(this.contentEl);
  }

  async onClose() {
    this.plugin.playerEl = null;
  }
}

VocalisTTSPlugin.internals = {
  ENGINE_BUNDLE, STRINGS, t, UI_LANG, trimWav, matchAlnum, parseSentences, PiperProcess, readCompleteWav,
  sanitizeFileName, wavHeader, wavPcm, chapterRanges, chapterLevel, currentChapterIndex, exportWorkerCount, normalizeName,
  PROFILES, SFX_WORDS, DUCK_GAIN, stripComments, sfxCue, allowCue, sentenceTimeline, applyDuck, ExportMixer, profileFromName
};

module.exports = VocalisTTSPlugin;
