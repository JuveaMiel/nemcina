// Sound as numbers: WAV files, resampling, loudness, and the detection of the end of speech.
// Pure functions over typed arrays: no microphone, no AudioContext, no clock, so all of it runs
// under `node --test`. audio.js feeds it with what the phone records.

/* ---------- WAV ---------- */

/**
 * Raw 16-bit little-endian mono PCM → a WAV file (44-byte header + the same bytes).
 * @param {Uint8Array} pcm an odd last byte is dropped
 * @param {number} sampleRate
 * @returns {ArrayBuffer}
 */
export function pcm16ToWav(pcm, sampleRate) {
  const size = pcm.length - (pcm.length % 2);
  const out = new ArrayBuffer(44 + size);
  const v = new DataView(out);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF'); v.setUint32(4, 36 + size, true); text(8, 'WAVE');
  text(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);                 // PCM
  v.setUint16(22, 1, true);                 // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);    // bytes per second
  v.setUint16(32, 2, true);                 // bytes per sample frame
  v.setUint16(34, 16, true);                // bits per sample
  text(36, 'data'); v.setUint32(40, size, true);
  new Uint8Array(out, 44).set(pcm.subarray(0, size));
  return out;
}

/**
 * Samples between −1 and 1 → 16-bit integers (clipped, not wrapped).
 * @param {Float32Array | number[]} samples
 * @returns {Int16Array}
 */
export function toInt16(samples) {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, Number.isFinite(samples[i]) ? samples[i] : 0));
    out[i] = Math.round(s < 0 ? s * 32768 : s * 32767);
  }
  return out;
}

/**
 * Float samples → a mono 16-bit WAV file.
 * @param {Float32Array | number[]} samples between −1 and 1
 * @param {number} sampleRate
 * @returns {ArrayBuffer}
 */
export function encodeWav(samples, sampleRate) {
  const ints = toInt16(samples);
  const bytes = new Uint8Array(ints.length * 2);
  const v = new DataView(bytes.buffer);
  for (let i = 0; i < ints.length; i++) v.setInt16(i * 2, ints[i], true);
  return pcm16ToWav(bytes, sampleRate);
}

/**
 * What a WAV header says (for tests and for the speech cache).
 * @param {ArrayBuffer} wav
 * @returns {{ sampleRate: number, channels: number, bits: number, samples: number, seconds: number } | null}
 */
export function wavInfo(wav) {
  if (!wav || wav.byteLength < 44) return null;
  const v = new DataView(wav);
  const tag = (at) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(36) !== 'data') return null;
  const sampleRate = v.getUint32(24, true);
  const channels = v.getUint16(22, true);
  const bits = v.getUint16(34, true);
  const samples = v.getUint32(40, true) / (channels * bits / 8);
  return { sampleRate, channels, bits, samples, seconds: samples / sampleRate };
}

/* ---------- resampling ---------- */

/**
 * Changes the sample rate. Going down, every output sample is the mean of the input samples it
 * covers (a plain low-pass, good enough for speech); going up, it is interpolated.
 * @param {Float32Array} samples
 * @param {number} from Hz
 * @param {number} to Hz
 * @returns {Float32Array}
 */
export function resample(samples, from, to) {
  if (!(from > 0) || !(to > 0)) throw new RangeError(`resample: bad rates ${from} → ${to}`);
  if (from === to || !samples.length) return Float32Array.from(samples);
  const ratio = from / to;
  const n = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(n);
  if (ratio > 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * ratio);
      const b = Math.min(samples.length, Math.max(a + 1, Math.floor((i + 1) * ratio)));
      let sum = 0;
      for (let k = a; k < b; k++) sum += samples[k];
      out[i] = sum / (b - a);
    }
  } else {
    for (let i = 0; i < n; i++) {
      const x = i * ratio;
      const a = Math.min(samples.length - 1, Math.floor(x));
      const b = Math.min(samples.length - 1, a + 1);
      out[i] = samples[a] + (samples[b] - samples[a]) * (x - a);
    }
  }
  return out;
}

/**
 * Joins recorded pieces into one array.
 * @param {Float32Array[]} chunks
 * @returns {Float32Array}
 */
export function joinChunks(chunks) {
  let n = 0;
  for (const c of chunks) n += c.length;
  const out = new Float32Array(n);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** Recordings are sent to the recogniser at this rate. */
export const STT_RATE = 16000;

/**
 * A recording (pieces at the microphone's rate) → a 16 kHz mono WAV, optionally only from
 * `fromMs` on (the silence before she started is not sent).
 * @param {Float32Array[]} chunks
 * @param {number} sampleRate the rate of `chunks`
 * @param {number} [fromMs]
 * @returns {ArrayBuffer}
 */
export function recordingToWav(chunks, sampleRate, fromMs = 0) {
  const all = joinChunks(chunks);
  const skip = Math.min(all.length, Math.max(0, Math.floor((fromMs / 1000) * sampleRate)));
  return encodeWav(resample(all.subarray(skip), sampleRate, STT_RATE), STT_RATE);
}

/* ---------- loudness ---------- */

/**
 * Root mean square of a frame: 0 for silence, about 0.02–0.3 for speech.
 * @param {Float32Array | number[]} frame
 * @returns {number}
 */
export function level(frame) {
  if (!frame.length) return 0;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  return Math.sqrt(sum / frame.length);
}

/* ---------- waiting ---------- */

/** How long a pause ends her turn, by the „Tempo čekání“ setting ("nem.pace"). */
export const PATIENCE_MS = { rychle: 900, klidne: 1400, trpelive: 2200 };
/** After this much silence the reply is prepared in advance (and thrown away if she goes on). */
export const EARLY_MS = 450;
/** With no speech at all the microphone is released quietly after this long. */
export const IDLE_MS = 45000;

/**
 * @param {unknown} pace "rychle" | "klidne" | "trpelive"
 * @returns {number} milliseconds; "klidne" for anything else
 */
export function patienceMs(pace) {
  return PATIENCE_MS[/** @type {string} */ (pace)] ?? PATIENCE_MS.klidne;
}

const MIN_THRESHOLD = 0.012;
const MAX_THRESHOLD = 0.06;       // in a loud room speech still only has to be this loud
const FLOOR_MAX = 0.04;
const CALIBRATE_MS = 200;
const CLEARLY_SPEECH = 0.08;

/**
 * Detects the start and the end of speech from loudness frames, with a noise floor that adapts
 * to the room. Feed it one `level()` per frame; every call returns what happened in that frame:
 *
 *   "speech"  she started speaking
 *   "early"   `earlyMs` of silence after speech: a good moment to start preparing the reply
 *   "resume"  she spoke again after "early": what was prepared is out of date
 *   "end"     `patienceMs` of silence after speech: her turn is over
 *   "idle"    `idleMs` passed and she never spoke (no failure: she was thinking)
 *   "max"     she has been speaking for `maxMs`
 *
 * Before she starts there is no deadline shorter than `idleMs`: she may think as long as she likes.
 * @param {{ earlyMs?: number, patienceMs?: number, frameMs?: number, idleMs?: number,
 *           maxMs?: number, startMs?: number, resumeMs?: number }} [o]
 *        startMs: this much continuous sound counts as speech; resumeMs: this much continuous
 *        sound after a pause counts as speaking again (a click does not)
 * @returns {{ push(lvl: number): string[], readonly phase: "waiting" | "speech" | "early" | "done",
 *             readonly startedAt: number, readonly lastSoundAt: number, readonly t: number,
 *             readonly threshold: number }}
 *          startedAt / lastSoundAt: milliseconds from the first frame (−1 before any speech)
 */
export function createEndpointer({ earlyMs = EARLY_MS, patienceMs: patience = PATIENCE_MS.klidne, frameMs = 20,
  idleMs = IDLE_MS, maxMs = 60000, startMs = 120, resumeMs = 60 } = {}) {
  let phase = 'waiting';
  let t = 0;
  let floor = -1;
  let loudRun = 0;
  let quiet = 0;
  let startedAt = -1;
  let lastSoundAt = -1;
  const early = Math.min(earlyMs, patience);
  const threshold = () => Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, (floor < 0 ? 0 : floor) * 3 + 0.002));

  return {
    get phase() { return phase; },
    get startedAt() { return startedAt; },
    get lastSoundAt() { return lastSoundAt; },
    get t() { return t; },
    get threshold() { return threshold(); },
    push(lvl) {
      const events = [];
      if (phase === 'done') return events;
      const x = Number.isFinite(lvl) && lvl > 0 ? lvl : 0;
      t += frameMs;
      if (floor < 0) floor = Math.min(x, 0.01);
      // the first moments measure the room, unless she is clearly speaking already
      const calibrating = phase === 'waiting' && t <= CALIBRATE_MS && x < CLEARLY_SPEECH;
      const loud = !calibrating && x > threshold();

      if (phase === 'waiting') {
        if (loud) {
          loudRun += frameMs;
          floor = Math.min(FLOOR_MAX, floor + (x - floor) * 0.005);     // a steady hum slowly becomes the floor
        } else {
          loudRun = 0;
          floor = Math.min(FLOOR_MAX, floor + (x - floor) * (calibrating ? 0.3 : 0.05));
        }
        if (loudRun >= startMs) {
          phase = 'speech';
          startedAt = Math.max(0, t - loudRun);
          lastSoundAt = t;
          quiet = 0;
          events.push('speech');
        } else if (t >= idleMs) {
          phase = 'done';
          events.push('idle');
        }
        return events;
      }

      if (loud) loudRun += frameMs; else loudRun = 0;
      if (loud && loudRun >= resumeMs) {
        quiet = 0;
        lastSoundAt = t;
        if (phase === 'early') { phase = 'speech'; events.push('resume'); }
      } else {
        quiet += frameMs;
      }
      if (phase === 'speech' && quiet >= early) { phase = 'early'; events.push('early'); }
      if (quiet >= patience) { phase = 'done'; events.push('end'); }
      else if (t - startedAt >= maxMs) { phase = 'done'; events.push('max'); }
      return events;
    },
  };
}
