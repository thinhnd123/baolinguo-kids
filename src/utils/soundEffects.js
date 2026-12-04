export function speakChinese(text, rate = 0.85) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = rate;
  utterance.pitch = 1.1;
  window.speechSynthesis.speak(utterance);
}

export function playSfx(type = 'correct') {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  const tone = (freq, start, duration, wave = 'sine', gainVal = 0.14) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(gainVal, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration);
  };

  if (type === 'correct') {
    tone(523.25, now, 0.12, 'triangle', 0.16);
    tone(659.25, now + 0.1, 0.12, 'triangle', 0.16);
    tone(783.99, now + 0.2, 0.25, 'triangle', 0.18);
  } else if (type === 'wrong') {
    tone(260, now, 0.16, 'sawtooth', 0.08);
    tone(210, now + 0.14, 0.22, 'sawtooth', 0.08);
  } else if (type === 'powerup') {
    tone(440, now, 0.09, 'sine', 0.14);
    tone(554.37, now + 0.08, 0.09, 'sine', 0.14);
    tone(659.25, now + 0.16, 0.09, 'sine', 0.14);
    tone(880, now + 0.24, 0.28, 'sine', 0.16);
  }
}