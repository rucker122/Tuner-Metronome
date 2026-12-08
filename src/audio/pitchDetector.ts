export interface PitchResult {
  frequency: number;
  clarity: number;
  rms: number;
}

export interface NoteInfo {
  midi: number;
  noteName: string;
  accidental: string;
  octave: number;
  fullName: string;
  cents: number;
  targetFrequency: number;
  frequency: number;
}

export interface StringTarget {
  stringNumber: number; // 6 (thickest) to 1 (thinnest)
  midi: number;
  label: string;
  noteDisplay: string;
  octave: number;
}

export type TuningPresetId = 'chromatic' | 'guitar-standard' | 'guitar-drop-d' | 'guitar-eb';

export interface TuningPreset {
  id: TuningPresetId;
  name: string;
  shortName: string;
  strings: StringTarget[];
}

const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const TUNING_PRESETS: TuningPreset[] = [
  {
    id: 'chromatic',
    name: '通用調音',
    shortName: '通用',
    strings: [],
  },
  {
    id: 'guitar-standard',
    name: '吉他標準 (EADGBE)',
    shortName: '標準吉他',
    strings: [
      { stringNumber: 6, midi: 40, label: 'E2', noteDisplay: 'E', octave: 2 },
      { stringNumber: 5, midi: 45, label: 'A2', noteDisplay: 'A', octave: 2 },
      { stringNumber: 4, midi: 50, label: 'D3', noteDisplay: 'D', octave: 3 },
      { stringNumber: 3, midi: 55, label: 'G3', noteDisplay: 'G', octave: 3 },
      { stringNumber: 2, midi: 59, label: 'B3', noteDisplay: 'B', octave: 3 },
      { stringNumber: 1, midi: 64, label: 'E4', noteDisplay: 'E', octave: 4 },
    ],
  },
  {
    id: 'guitar-drop-d',
    name: 'Drop D (DADGBE)',
    shortName: 'Drop D',
    strings: [
      { stringNumber: 6, midi: 38, label: 'D2', noteDisplay: 'D', octave: 2 },
      { stringNumber: 5, midi: 45, label: 'A2', noteDisplay: 'A', octave: 2 },
      { stringNumber: 4, midi: 50, label: 'D3', noteDisplay: 'D', octave: 3 },
      { stringNumber: 3, midi: 55, label: 'G3', noteDisplay: 'G', octave: 3 },
      { stringNumber: 2, midi: 59, label: 'B3', noteDisplay: 'B', octave: 3 },
      { stringNumber: 1, midi: 64, label: 'E4', noteDisplay: 'E', octave: 4 },
    ],
  },
  {
    id: 'guitar-eb',
    name: '降半音 (Eb)',
    shortName: '降半音',
    strings: [
      { stringNumber: 6, midi: 39, label: 'E♭2', noteDisplay: 'E♭', octave: 2 },
      { stringNumber: 5, midi: 44, label: 'A♭2', noteDisplay: 'A♭', octave: 2 },
      { stringNumber: 4, midi: 49, label: 'D♭3', noteDisplay: 'D♭', octave: 3 },
      { stringNumber: 3, midi: 54, label: 'G♭3', noteDisplay: 'G♭', octave: 3 },
      { stringNumber: 2, midi: 58, label: 'B♭3', noteDisplay: 'B♭', octave: 3 },
      { stringNumber: 1, midi: 63, label: 'E♭4', noteDisplay: 'E♭', octave: 4 },
    ],
  },
];

export function midiToFrequency(midi: number, a4Hz: number): number {
  return a4Hz * Math.pow(2, (midi - 69) / 12);
}

export function frequencyToNote(
  frequency: number,
  a4Hz: number,
  preferFlat = false
): NoteInfo {
  const exactMidi = 69 + 12 * Math.log2(frequency / a4Hz);
  const midi = Math.round(exactMidi);
  const rawCents = Math.round((exactMidi - midi) * 100);
  const cents = rawCents === 0 ? 0 : rawCents;
  const targetFrequency = midiToFrequency(midi, a4Hz);

  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  const rawName = preferFlat ? NOTE_NAMES_FLAT[noteIndex] : NOTE_NAMES_SHARP[noteIndex];

  const noteName = rawName[0];
  const accidental = rawName.length > 1 ? (rawName[1] === '#' ? '♯' : '♭') : '';

  return {
    midi,
    noteName,
    accidental,
    octave,
    fullName: `${noteName}${accidental}${octave}`,
    cents,
    targetFrequency,
    frequency,
  };
}

export function findClosestString(
  frequency: number,
  strings: StringTarget[],
  a4Hz: number
): { target: StringTarget; centsDiff: number } | null {
  if (strings.length === 0) return null;

  let closest = strings[0];
  let minAbsCents = Infinity;
  let bestCents = 0;

  for (const s of strings) {
    const targetFreq = midiToFrequency(s.midi, a4Hz);
    const centsDiff = 1200 * Math.log2(frequency / targetFreq);
    const absCents = Math.abs(centsDiff);
    if (absCents < minAbsCents) {
      minAbsCents = absCents;
      bestCents = centsDiff;
      closest = s;
    }
  }

  return {
    target: closest,
    centsDiff: Math.round(bestCents),
  };
}

/**
 * YIN pitch detection algorithm (de Cheveigné & Kawahara, 2002)
 * Well-suited for electric guitar & acoustic instruments because the
 * first-dip cumulative mean normalized difference suppresses octave errors.
 */
export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  options?: {
    minFreq?: number;
    maxFreq?: number;
    threshold?: number;
    minRms?: number;
  }
): PitchResult | null {
  const minFreq = options?.minFreq ?? 55; // Below 6th string Drop D / 7-string B1
  const maxFreq = options?.maxFreq ?? 1400; // Above 24th fret high E
  const threshold = options?.threshold ?? 0.15;
  const minRms = options?.minRms ?? 0.006;

  const bufferSize = buffer.length;
  const halfSize = Math.floor(bufferSize / 2);

  // Remove DC offset and compute RMS
  let mean = 0;
  for (let i = 0; i < bufferSize; i++) {
    mean += buffer[i];
  }
  mean /= bufferSize;

  let sumSquares = 0;
  for (let i = 0; i < bufferSize; i++) {
    const centered = buffer[i] - mean;
    sumSquares += centered * centered;
  }
  const rms = Math.sqrt(sumSquares / bufferSize);

  if (rms < minRms) {
    return null;
  }

  const tauMin = Math.max(2, Math.floor(sampleRate / maxFreq));
  const tauMax = Math.min(halfSize - 1, Math.ceil(sampleRate / minFreq));

  if (tauMax <= tauMin) {
    return null;
  }

  // Step 2 & 3: Difference function + Cumulative Mean Normalized Difference (CMNDF)
  const cmndf = new Float32Array(tauMax + 1);
  cmndf[0] = 1;

  let runningSum = 0;
  for (let tau = 1; tau <= tauMax; tau++) {
    let diff = 0;
    for (let j = 0; j < halfSize; j++) {
      const delta = buffer[j] - buffer[j + tau];
      diff += delta * delta;
    }
    runningSum += diff;
    cmndf[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
  }

  // Step 4: Absolute threshold - find the FIRST valley below threshold
  let tauEstimate = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= tauMax && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  // Fallback for softer/sustained guitar decay if a clear dip exists under 0.24
  if (tauEstimate === -1) {
    let bestTau = -1;
    let minVal = 0.24;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (bestTau === -1) {
      return null;
    }
    tauEstimate = bestTau;
  }

  // Step 5: Parabolic interpolation for sub-sample frequency accuracy
  let betterTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate < tauMax) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-10) {
      const adjustment = (s2 - s0) / denom;
      if (Math.abs(adjustment) < 1) {
        betterTau = tauEstimate + adjustment;
      }
    }
  }

  const frequency = sampleRate / betterTau;
  if (!Number.isFinite(frequency) || frequency < minFreq || frequency > maxFreq) {
    return null;
  }

  return {
    frequency,
    clarity: Math.max(0, Math.min(1, 1 - cmndf[tauEstimate])),
    rms,
  };
}
