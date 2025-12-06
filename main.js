import { AVAILABLE_VOICES, VoiceName, DEFAULT_SINGLE_PROMPT, DEFAULT_MULTI_PROMPT, DEFAULT_MULTI_PROMPT_3 } from './constants.js';
import { generateSpeech } from './geminiService.js';
import { audioBufferToWav } from './audioUtils.js';

// --- State ---
const state = {
  text: DEFAULT_SINGLE_PROMPT,
  mode: 'single', // 'single' | 'multi'
  voice: VoiceName.Puck,
  speakerCount: 2,
  multiSpeakerConfig: {
    speaker1: VoiceName.Kore,
    speaker2: VoiceName.Fenrir,
    speaker3: VoiceName.Zephyr
  },
  generatedAudio: null, // { buffer, duration }
  isPlaying: false
};

// --- Audio Globals ---
let audioContext = null;
let sourceNode = null;
let startTime = 0;
let pauseOffset = 0;
let animationId = null;

// --- DOM Elements ---
const dom = {
  textInput: document.getElementById('text-input'),
  charCount: document.getElementById('char-count'),
  btnModeSingle: document.getElementById('btn-mode-single'),
  btnModeMulti: document.getElementById('btn-mode-multi'),
  speakerControlsSingle: document.getElementById('speaker-controls-single'),
  speakerControlsMulti: document.getElementById('speaker-controls-multi'),
  voiceList: document.getElementById('voice-list'),
  btnSpeaker2: document.getElementById('btn-speaker-count-2'),
  btnSpeaker3: document.getElementById('btn-speaker-count-3'),
  selectSpeaker1: document.getElementById('select-speaker-1'),
  selectSpeaker2: document.getElementById('select-speaker-2'),
  selectSpeaker3: document.getElementById('select-speaker-3'),
  containerSpeaker3: document.getElementById('container-speaker-3'),
  hintConversation: document.getElementById('hint-conversation'),
  hintSpeakerC: document.getElementById('hint-speaker-c'),
  btnGenerate: document.getElementById('btn-generate'),
  loadingSpinner: document.getElementById('loading-spinner'),
  iconMic: document.getElementById('icon-mic'),
  btnText: document.getElementById('btn-text'),
  errorMessage: document.getElementById('error-message'),
  errorText: document.getElementById('error-text'),
  visualizerCanvas: document.getElementById('visualizer-canvas'),
  visualizerEmpty: document.getElementById('visualizer-empty-state'),
  playbackControls: document.getElementById('playback-controls'),
  btnPlayPause: document.getElementById('btn-play-pause'),
  iconPlay: document.getElementById('icon-play'),
  iconPause: document.getElementById('icon-pause'),
  playbackStatus: document.getElementById('playback-status'),
  audioMeta: document.getElementById('audio-meta'),
  btnDownload: document.getElementById('btn-download')
};

// --- Initialization ---
function init() {
  renderVoices();
  renderMultiSelectors();
  updateUI();
  setupEventListeners();
  drawVisualizerLoop();
}

// --- Rendering & UI Updates ---
function renderVoices() {
  dom.voiceList.innerHTML = '';
  AVAILABLE_VOICES.forEach(voice => {
    const btn = document.createElement('button');
    btn.className = `w-full flex items-center justify-between p-3 rounded-lg border transition-all ${
      state.voice === voice.name 
        ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300' 
        : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600 hover:bg-slate-700/50'
    }`;
    btn.innerHTML = `
      <span class="font-medium">${voice.name}</span>
      <span class="text-xs opacity-70 px-2 py-0.5 rounded-full bg-slate-900/50 border border-slate-700">${voice.gender}</span>
    `;
    btn.onclick = () => {
      state.voice = voice.name;
      renderVoices();
    };
    dom.voiceList.appendChild(btn);
  });
}

function renderMultiSelectors() {
  const populate = (select, currentVal, callback) => {
    select.innerHTML = '';
    AVAILABLE_VOICES.forEach(v => {
      const opt = document.createElement('option');
      opt.value = v.name;
      opt.text = v.label;
      opt.selected = v.name === currentVal;
      select.appendChild(opt);
    });
    select.onchange = (e) => callback(e.target.value);
  };

  populate(dom.selectSpeaker1, state.multiSpeakerConfig.speaker1, (val) => state.multiSpeakerConfig.speaker1 = val);
  populate(dom.selectSpeaker2, state.multiSpeakerConfig.speaker2, (val) => state.multiSpeakerConfig.speaker2 = val);
  populate(dom.selectSpeaker3, state.multiSpeakerConfig.speaker3, (val) => state.multiSpeakerConfig.speaker3 = val);
}

function updateUI() {
  // Text Input
  dom.textInput.value = state.text;
  dom.charCount.innerText = state.text.length;

  // Mode Tabs
  if (state.mode === 'single') {
    dom.btnModeSingle.className = "flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all bg-indigo-600 text-white shadow-lg";
    dom.btnModeMulti.className = "flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all text-slate-400 hover:text-slate-200";
    dom.speakerControlsSingle.classList.remove('hidden');
    dom.speakerControlsMulti.classList.add('hidden');
    dom.hintConversation.classList.add('hidden');
  } else {
    dom.btnModeSingle.className = "flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all text-slate-400 hover:text-slate-200";
    dom.btnModeMulti.className = "flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all bg-purple-600 text-white shadow-lg";
    dom.speakerControlsSingle.classList.add('hidden');
    dom.speakerControlsMulti.classList.remove('hidden');
    dom.hintConversation.classList.remove('hidden');
  }

  // Speaker Count
  if (state.speakerCount === 2) {
    dom.btnSpeaker2.className = "flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-md transition-all bg-slate-700 text-white shadow-sm";
    dom.btnSpeaker3.className = "flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-md transition-all text-slate-500 hover:text-slate-300";
    dom.containerSpeaker3.classList.add('hidden');
    dom.hintSpeakerC.classList.add('hidden');
  } else {
    dom.btnSpeaker2.className = "flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-md transition-all text-slate-500 hover:text-slate-300";
    dom.btnSpeaker3.className = "flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-md transition-all bg-slate-700 text-white shadow-sm";
    dom.containerSpeaker3.classList.remove('hidden');
    dom.hintSpeakerC.classList.remove('hidden');
  }

  // Playback UI
  if (state.generatedAudio) {
    dom.playbackControls.classList.remove('hidden');
    dom.visualizerEmpty.classList.add('hidden');
    dom.audioMeta.innerText = `${state.generatedAudio.duration.toFixed(2)}s • 24kHz Mono`;
  } else {
    dom.playbackControls.classList.add('hidden');
    dom.visualizerEmpty.classList.remove('hidden');
  }

  // Play Button State
  if (state.isPlaying) {
    dom.iconPlay.classList.add('hidden');
    dom.iconPause.classList.remove('hidden');
    dom.playbackStatus.innerText = "Playing...";
  } else {
    dom.iconPlay.classList.remove('hidden');
    dom.iconPause.classList.add('hidden');
    dom.playbackStatus.innerText = "Generated Audio";
  }
}

// --- Event Listeners ---
function setupEventListeners() {
  dom.textInput.addEventListener('input', (e) => {
    state.text = e.target.value;
    dom.charCount.innerText = state.text.length;
  });

  dom.btnModeSingle.onclick = () => {
    state.mode = 'single';
    state.text = DEFAULT_SINGLE_PROMPT;
    stopAudio();
    state.generatedAudio = null;
    updateUI();
  };

  dom.btnModeMulti.onclick = () => {
    state.mode = 'multi';
    state.text = state.speakerCount === 3 ? DEFAULT_MULTI_PROMPT_3 : DEFAULT_MULTI_PROMPT;
    stopAudio();
    state.generatedAudio = null;
    updateUI();
  };

  dom.btnSpeaker2.onclick = () => {
    state.speakerCount = 2;
    state.text = DEFAULT_MULTI_PROMPT;
    stopAudio();
    state.generatedAudio = null;
    updateUI();
  };

  dom.btnSpeaker3.onclick = () => {
    state.speakerCount = 3;
    state.text = DEFAULT_MULTI_PROMPT_3;
    stopAudio();
    state.generatedAudio = null;
    updateUI();
  };

  dom.btnGenerate.onclick = async () => {
    if (!state.text.trim()) return;

    // UI Loading state
    dom.btnGenerate.disabled = true;
    dom.loadingSpinner.classList.remove('hidden');
    dom.iconMic.classList.add('hidden');
    dom.btnText.innerText = "Generating...";
    dom.errorMessage.classList.add('hidden');
    stopAudio();

    // Init Audio Context
    if (!audioContext) {
      audioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
    }
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    try {
      const buffer = await generateSpeech(state, audioContext);
      state.generatedAudio = {
        buffer,
        duration: buffer.duration
      };
      pauseOffset = 0;
    } catch (err) {
      dom.errorText.innerText = err.message || "Failed to generate.";
      dom.errorMessage.classList.remove('hidden');
    } finally {
      dom.btnGenerate.disabled = false;
      dom.loadingSpinner.classList.add('hidden');
      dom.iconMic.classList.remove('hidden');
      dom.btnText.innerText = "Generate Speech";
      updateUI();
    }
  };

  dom.btnPlayPause.onclick = () => {
    if (state.isPlaying) {
      pauseAudio();
    } else {
      playAudio();
    }
    updateUI();
  };

  dom.btnDownload.onclick = () => {
    if (!state.generatedAudio) return;
    const blob = audioBufferToWav(state.generatedAudio.buffer);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemini-vox-${Date.now()}.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };
}

// --- Audio Playback Logic ---
function playAudio() {
  if (!state.generatedAudio || !audioContext) return;
  
  const ctx = audioContext;
  sourceNode = ctx.createBufferSource();
  sourceNode.buffer = state.generatedAudio.buffer;
  sourceNode.connect(ctx.destination);
  
  const startAt = ctx.currentTime;
  sourceNode.start(startAt, pauseOffset);
  
  startTime = startAt;
  state.isPlaying = true;

  sourceNode.onended = () => {
    // Check if it ended naturally
    if (state.isPlaying && ctx.currentTime >= startAt + state.generatedAudio.duration - pauseOffset) {
      state.isPlaying = false;
      pauseOffset = 0;
      updateUI();
    }
  };
}

function pauseAudio() {
  if (sourceNode && audioContext && state.isPlaying) {
    try {
      sourceNode.stop();
    } catch (e) {}
    sourceNode = null;
    pauseOffset += audioContext.currentTime - startTime;
    state.isPlaying = false;
  }
}

function stopAudio() {
  if (sourceNode) {
    try { sourceNode.stop(); } catch(e) {}
    sourceNode = null;
  }
  pauseOffset = 0;
  state.isPlaying = false;
}

// --- Visualizer ---
function drawVisualizerLoop() {
  requestAnimationFrame(drawVisualizerLoop);
  
  const canvas = dom.visualizerCanvas;
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;

  ctx.clearRect(0, 0, width, height);

  // If no audio buffer, just clear and return
  if (!state.generatedAudio || !state.generatedAudio.buffer) return;

  const buffer = state.generatedAudio.buffer;
  const data = buffer.getChannelData(0);
  const step = Math.ceil(data.length / width);
  const amp = height / 2;

  // Simple static waveform visualization for the buffer
  // If playing, we could make it animated (FFT), but static waveform is fine for TTS
  
  ctx.beginPath();
  ctx.moveTo(0, amp);
  
  // Gradient styling
  const gradient = ctx.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, '#60a5fa'); 
  gradient.addColorStop(0.5, '#a78bfa'); 
  gradient.addColorStop(1, '#f472b6'); 
  
  ctx.lineWidth = 2;
  ctx.strokeStyle = gradient;

  for (let i = 0; i < width; i++) {
    let min = 1.0;
    let max = -1.0;
    for (let j = 0; j < step; j++) {
      const datum = data[i * step + j];
      if (datum < min) min = datum;
      if (datum > max) max = datum;
    }
    ctx.lineTo(i, (1 + min) * amp);
    ctx.lineTo(i, (1 + max) * amp);
  }
  
  ctx.stroke();
  
  // Draw playback progress line if playing
  if (state.generatedAudio) {
    let currentPos = 0;
    if (state.isPlaying) {
      currentPos = (audioContext.currentTime - startTime + pauseOffset) / state.generatedAudio.duration;
    } else if (pauseOffset > 0) {
      currentPos = pauseOffset / state.generatedAudio.duration;
    }
    
    if (currentPos > 0 && currentPos <= 1) {
       const x = currentPos * width;
       ctx.beginPath();
       ctx.strokeStyle = '#ffffff';
       ctx.lineWidth = 2;
       ctx.moveTo(x, 0);
       ctx.lineTo(x, height);
       ctx.stroke();
    }
  }
}

// Start App
init();