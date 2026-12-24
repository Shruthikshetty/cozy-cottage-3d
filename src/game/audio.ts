let audioCtx: AudioContext | null = null;

export function playTone(
  freq: number,
  dur: number,
  muted: boolean,
  type: OscillatorType = 'sine',
  vol = 0.05,
): void {
  if (muted) return;
  if (!audioCtx) {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
