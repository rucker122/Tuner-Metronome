import { useCallback, useEffect, useRef, useState } from 'react';
import { MetronomeEngine, type MetronomeSound } from '../audio/metronomeEngine';

export const MIN_BPM = 40;
export const MAX_BPM = 240;

export interface UseMetronomeReturn {
  isPlaying: boolean;
  bpm: number;
  beatsPerMeasure: number;
  accentFirstBeat: boolean;
  sound: MetronomeSound;
  activeBeat: number | null;
  beatTick: number;
  setBpm: (nextBpm: number) => void;
  adjustBpm: (delta: number) => void;
  setBeatsPerMeasure: (beats: number) => void;
  setAccentFirstBeat: (accent: boolean) => void;
  setSound: (sound: MetronomeSound) => void;
  start: () => void;
  stop: () => void;
  toggle: () => void;
  tapTempo: () => void;
}

function clampBpm(value: number): number {
  return Math.max(MIN_BPM, Math.min(MAX_BPM, Math.round(value)));
}

export function useMetronome(): UseMetronomeReturn {
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpmState] = useState(100);
  const [beatsPerMeasure, setBeatsPerMeasureState] = useState(4);
  const [accentFirstBeat, setAccentFirstBeatState] = useState(true);
  const [sound, setSoundState] = useState<MetronomeSound>('woodblock');
  const [activeBeat, setActiveBeat] = useState<number | null>(null);
  const [beatTick, setBeatTick] = useState(0);

  const engineRef = useRef<MetronomeEngine | null>(null);
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    const engine = new MetronomeEngine(
      {
        bpm: 100,
        beatsPerMeasure: 4,
        accentFirstBeat: true,
        sound: 'woodblock',
      },
      (beatIndex) => {
        setActiveBeat(beatIndex);
        setBeatTick((prev) => prev + 1);
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const setBpm = useCallback((nextBpm: number) => {
    const clamped = clampBpm(nextBpm);
    setBpmState(clamped);
    engineRef.current?.updateConfig({ bpm: clamped });
  }, []);

  const adjustBpm = useCallback((delta: number) => {
    setBpmState((prev) => {
      const clamped = clampBpm(prev + delta);
      engineRef.current?.updateConfig({ bpm: clamped });
      return clamped;
    });
  }, []);

  const setBeatsPerMeasure = useCallback((beats: number) => {
    setBeatsPerMeasureState(beats);
    engineRef.current?.updateConfig({ beatsPerMeasure: beats });
  }, []);

  const setAccentFirstBeat = useCallback((accent: boolean) => {
    setAccentFirstBeatState(accent);
    engineRef.current?.updateConfig({ accentFirstBeat: accent });
  }, []);

  const setSound = useCallback((nextSound: MetronomeSound) => {
    setSoundState(nextSound);
    engineRef.current?.updateConfig({ sound: nextSound });
  }, []);

  const start = useCallback(() => {
    engineRef.current?.start();
    setIsPlaying(true);
  }, []);

  const stop = useCallback(() => {
    engineRef.current?.stop();
    setIsPlaying(false);
    setActiveBeat(null);
  }, []);

  const toggle = useCallback(() => {
    if (isPlaying) {
      stop();
    } else {
      start();
    }
  }, [isPlaying, start, stop]);

  const tapTempo = useCallback(() => {
    const now = performance.now();
    const taps = tapTimesRef.current;

    // Reset tap history if paused more than 2 seconds
    if (taps.length > 0 && now - taps[taps.length - 1] > 2000) {
      tapTimesRef.current = [now];
      return;
    }

    taps.push(now);
    if (taps.length > 6) {
      taps.shift();
    }

    if (taps.length >= 2) {
      let totalInterval = 0;
      for (let i = 1; i < taps.length; i++) {
        totalInterval += taps[i] - taps[i - 1];
      }
      const avgMs = totalInterval / (taps.length - 1);
      if (avgMs > 0) {
        const estimatedBpm = clampBpm(60000 / avgMs);
        setBpm(estimatedBpm);
      }
    }
  }, [setBpm]);

  return {
    isPlaying,
    bpm,
    beatsPerMeasure,
    accentFirstBeat,
    sound,
    activeBeat,
    beatTick,
    setBpm,
    adjustBpm,
    setBeatsPerMeasure,
    setAccentFirstBeat,
    setSound,
    start,
    stop,
    toggle,
    tapTempo,
  };
}
