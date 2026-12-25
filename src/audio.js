// All sound is synthesised, so there is nothing to license and nothing to load.

const SCALE = [0, 2, 4, 7, 9]; // major pentatonic
const note = (step, base = 220) => base * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

const LOUD = 1.1;
const UNDER = 0.4; // the music sits under the cues: the wind, the pins and the hits are the game

export function createAudio() {
  let ctx = null;
  let out = null;
  let hiss = null;
  let muted = false;
  let nextBeat = 0;
  let beat = 0;

  function wake() {
    if (ctx) return void ctx.resume();
    ctx = new AudioContext();
    out = ctx.createGain();
    out.gain.value = muted ? 0 : LOUD;
    const limiter = ctx.createDynamicsCompressor();
    out.connect(limiter).connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    nextBeat = ctx.currentTime + 0.1;
  }

  function tone(freq, { at = 0, length = 0.4, gain = 0.2, type = 'sine', bend = 1 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (bend !== 1) osc.frequency.exponentialRampToValueAtTime(freq * bend, t + length);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(gain, t + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(amp).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  function wind(from, to, length, gain) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = hiss;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 0.8;
    band.frequency.setValueAtTime(from, t);
    band.frequency.exponentialRampToValueAtTime(to, t + length);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + length * 0.35);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.connect(band).connect(amp).connect(out);
    source.start(t);
    source.stop(t + length);
  }

  // Four chords, one plucked line. Quiet enough for a loud hall, there when it is not.
  const BASS = [-5, -7, -8, -6];
  const LINE = [5, 7, 9, 7, 8, 7, 5, 4, 5, 9, 10, 9, 7, 5, 4, 2];

  return {
    wake,
    toggle() {
      muted = !muted;
      if (out) out.gain.value = muted ? 0 : LOUD;
      return muted;
    },
    /** Call every frame; schedules the music slightly ahead. */
    music(level) {
      if (!ctx || muted) return;
      level *= UNDER;
      if (nextBeat < ctx.currentTime - 1) nextBeat = ctx.currentTime;
      while (nextBeat < ctx.currentTime + 0.12) {
        const at = Math.max(0, nextBeat - ctx.currentTime);
        const bar = Math.floor(beat / 8) % 4;
        if (beat % 8 === 0) {
          tone(note(BASS[bar]), { at, length: 2.4, gain: 0.13 * level, type: 'triangle' });
          tone(note(BASS[bar] + 5), { at, length: 2.4, gain: 0.045 * level });
          tone(note(BASS[bar] + 7), { at, length: 2.4, gain: 0.045 * level });
        }
        if (beat % 2 === 0 || beat % 16 === 11) {
          const step = LINE[Math.floor(beat / 2) % 16];
          tone(note(step), { at, length: 0.7, gain: 0.07 * level, type: 'triangle' });
          tone(note(step), { at: at + 0.33, length: 0.5, gain: 0.02 * level });
        }
        beat++;
        nextBeat += 0.27;
      }
    },
    open: () => wind(300, 1800, 0.55, 1.1),
    close: () => wind(1500, 220, 0.5, 1.1),
    pin: (i) => {
      tone(note(8 + i), { length: 0.16, gain: 0.34, type: 'triangle' });
      tone(120, { length: 0.09, gain: 0.45, bend: 0.5 });
    },
    hit: (points, i) =>
      points > 0
        ? tone(note(6 + i * 2 + (points === 100 ? 5 : 0)), { length: 0.5, gain: 0.2 + points / 500 })
        : tone(110, { length: 0.25, gain: 0.4, type: 'triangle', bend: 0.7 }),
    clean: () => [10, 12, 14, 17].forEach((s, i) => tone(note(s), { at: i * 0.07, length: 0.8, gain: 0.2 })),
    end: () => [5, 7, 9, 10, 14].forEach((s, i) => tone(note(s), { at: i * 0.11, length: 1.4, gain: 0.13, type: 'triangle' })),
  };
}
