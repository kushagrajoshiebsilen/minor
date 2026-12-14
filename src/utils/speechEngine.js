import { getLanguageMeta } from '../i18n/languages';
import { asDataUrl, request } from './api';

let playback;
let pendingSpeech;
let speechGeneration = 0;

export function stopSpeaking() {
  speechGeneration++;
  pendingSpeech?.abort();
  pendingSpeech = null;
  if (playback) {
    playback.pause();
    playback = null;
  }
  globalThis.speechSynthesis?.cancel();
}

export async function speakText(text, language = 'en', onEnd, { localOnly = false } = {}) {
  stopSpeaking();
  const version = speechGeneration;
  const controller = new AbortController();
  pendingSpeech = controller;
  if (!text) return false;
  let url;
  let timer;
  try {
    if (localOnly) throw Error('Use device speech');
    const blob = await request('/api/tts', { method: 'POST', body: { text, language }, signal: controller.signal });
    if (version !== speechGeneration) return false;
    url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    playback = audio;
    await audio.play();
    await new Promise((resolve) => {
      audio.onended = audio.onerror = resolve;
      controller.signal.addEventListener('abort', resolve, { once: true });
      timer = setTimeout(resolve, 42_000);
    });
    return version === speechGeneration;
  } catch {
    if (version !== speechGeneration) return false;
    const speech = globalThis.speechSynthesis;
    const code = getLanguageMeta(language).speechCode;
    const voice = speech?.getVoices().find((item) => item.lang.toLowerCase().startsWith(language + '-')
      || item.lang.toLowerCase() === language) || (localOnly ? speech?.getVoices().find((item) => item.default) : null);
    if (!voice) return false;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = code;
    await new Promise((resolve) => {
      utterance.onend = utterance.onerror = resolve;
      controller.signal.addEventListener('abort', resolve, { once: true });
      timer = setTimeout(resolve, 42_000);
      speech.speak(utterance);
    });
    return version === speechGeneration;
  } finally {
    clearTimeout(timer);
    if (url) URL.revokeObjectURL(url);
    if (version === speechGeneration) {
      playback = pendingSpeech = null;
      onEnd?.();
    }
  }
}

function nativeAnswer(language, signal, onListening) {
  const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!Recognition) throw Error('Speech unavailable');
  const recognizer = new Recognition();
  recognizer.lang = getLanguageMeta(language).speechCode;
  recognizer.continuous = false;
  return new Promise((resolve, reject) => {
    let result = '';
    recognizer.onstart = onListening;
    recognizer.onresult = (event) => { result = event.results[event.resultIndex]?.[0]?.transcript || ''; };
    recognizer.onerror = (event) => reject(Error(event.error));
    recognizer.onend = () => resolve(result.trim());
    signal.addEventListener('abort', () => { recognizer.abort(); resolve(''); }, { once: true });
    recognizer.start();
  });
}

function previewSpeech(language, track, onInterim) {
  const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  if (!Recognition || !track || !onInterim) return;
  try {
    const recognizer = new Recognition();
    recognizer.lang = getLanguageMeta(language).speechCode;
    recognizer.interimResults = true;
    recognizer.continuous = true;
    recognizer.onresult = (event) => onInterim(
      Array.from(event.results, (result) => result[0]?.transcript || '').join(' ').trim(),
    );
    recognizer.start(track);
    return () => {
      recognizer.onresult = null;
      try { recognizer.abort(); } catch { /* Preview already ended. */ }
    };
  } catch {
    // The audio API still records and saves the final answer.
  }
}

async function toSpeechWav(blob, audio) {
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!audio || !Offline) return blob;
  try {
    const decoded = await audio.decodeAudioData(await blob.arrayBuffer());
    const rate = 16000;
    const offline = new Offline(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const samples = (await offline.startRendering()).getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const header = new DataView(buffer);
    const write = (offset, label) => Array.from(label).forEach((letter, index) => header.setUint8(offset + index, letter.charCodeAt(0)));
    write(0, 'RIFF');
    header.setUint32(4, buffer.byteLength - 8, true);
    write(8, 'WAVEfmt ');
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true);
    header.setUint16(22, 1, true);
    header.setUint32(24, rate, true);
    header.setUint32(28, rate * 2, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    write(36, 'data');
    header.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      header.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
    }
    return new Blob([buffer], { type: 'audio/wav' });
  } catch {
    return blob;
  }
}

export async function listenForAnswer({ language, question, format, choices, signal, onListening, onProcessing, onInterim }) {
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) return nativeAnswer(language, signal, onListening);
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  if (signal.aborted) { stream.getTracks().forEach((track) => track.stop()); return ''; }
  let audio;
  let stopPreview;
  let timer;
  let timeout;
  let detectedVoice = false;
  try {
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    const recording = new Promise((resolve, reject) => {
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = (event) => reject(event.error);
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType.split(';')[0] }));
    });
    const stop = () => { if (recorder.state === 'recording') recorder.stop(); };
    signal.addEventListener('abort', stop, { once: true });
    const AudioEngine = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (AudioEngine) {
      audio = new AudioEngine();
      audio.resume().catch(() => {});
      const meter = audio.createAnalyser();
      meter.fftSize = 1024;
      audio.createMediaStreamSource(stream).connect(meter);
      const samples = new Float32Array(meter.fftSize);
      let loudFrames = 0;
      let lastVoice = 0;
      timer = setInterval(() => {
        meter.getFloatTimeDomainData(samples);
        const volume = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
        if (volume > 0.014) {
          loudFrames++;
          if (loudFrames >= 2) { detectedVoice = true; lastVoice = performance.now(); }
        } else if (lastVoice && performance.now() - lastVoice > 1450) {
          stop();
        }
      }, 80);
    }
    timeout = setTimeout(stop, 24_000);
    recorder.start();
    stopPreview = previewSpeech(language, stream.getAudioTracks()[0], onInterim);
    onListening?.();
    const blob = await recording;
    stopPreview?.();
    stopPreview = undefined;
    stream.getTracks().forEach((track) => track.stop());
    clearInterval(timer);
    if (signal.aborted || !blob.size || (audio?.state === 'running' && !detectedVoice)) return '';
    onProcessing?.();
    try {
      const encoded = await toSpeechWav(blob, audio);
      if (signal.aborted) return '';
      const result = await request('/api/speech/transcribe', {
        method: 'POST', body: { audio: await asDataUrl(encoded), language, question, format, choices }, signal,
      });
      return result.text?.trim() || '';
    } catch (error) {
      if (signal.aborted) return '';
      if (globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition) return nativeAnswer(language, signal, onListening);
      throw error;
    }
  } finally {
    clearInterval(timer);
    clearTimeout(timeout);
    stopPreview?.();
    stream.getTracks().forEach((track) => track.stop());
    audio?.close().catch(() => {});
  }
}
