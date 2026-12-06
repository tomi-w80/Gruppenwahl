let audio: AudioContext | undefined;
export function enableAudio() {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume().catch(() => undefined);
}
function notes(sequence: number[], volume: number, step: number, type: OscillatorType) {
  if (!audio || audio.state !== 'running' || volume === 0) return;
  for (const [i, hz] of sequence.entries()) {
    if (!hz) continue;
    const start = audio.currentTime + i * step;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.095 * volume + 0.001, start + .027);
    gain.gain.exponentialRampToValueAtTime(0.001, start + step + .055);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + step + .06);
  }
}
export function effect(kind: 'roll' | 'reveal' | 'final', volume: number) {
  const melody = { roll: [147, 220, 196, 262, 392], reveal: [523, 659, 784, 1047], final: [392, 523, 659, 784, 1047, 0, 784, 1047, 1319] };
  notes(melody[kind], volume, kind === 'roll' ? .09 : .12, 'triangle');
}
export function background(volume: number) {
  const loop = [262, 0, 392, 440, 523, 0, 440, 392, 294, 0, 440, 523, 587, 0, 523, 392];
  const play = () => notes(loop, volume * .50, .26, 'sine');
  play();
  const timer = setInterval(play, loop.length * 260);
  return () => clearInterval(timer);
}
