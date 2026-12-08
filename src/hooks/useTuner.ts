import { useCallback, useEffect, useRef, useState } from 'react';
import { detectPitchYIN, frequencyToNote, type NoteInfo } from '../audio/pitchDetector';

interface UseTunerOptions {
  a4Hz: number;
  preferFlat?: boolean;
  paused?: boolean;
}

export interface UseTunerReturn {
  isListening: boolean;
  note: NoteInfo | null;
  isHolding: boolean;
  signalLevel: number;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
  toggle: () => Promise<void>;
}

function getMedian(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function useTuner({
  a4Hz,
  preferFlat = false,
  paused = false,
}: UseTunerOptions): UseTunerReturn {
  const [isListening, setIsListening] = useState(false);
  const [note, setNote] = useState<NoteInfo | null>(null);
  const [isHolding, setIsHolding] = useState(false);
  const [signalLevel, setSignalLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const a4Ref = useRef(a4Hz);
  const preferFlatRef = useRef(preferFlat);
  const pausedRef = useRef(paused);

  useEffect(() => {
    a4Ref.current = a4Hz;
  }, [a4Hz]);

  useEffect(() => {
    preferFlatRef.current = preferFlat;
  }, [preferFlat]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bufferRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const rafRef = useRef<number | null>(null);

  // Smoothing & hold state
  const recentFreqsRef = useRef<number[]>([]);
  const smoothedFreqRef = useRef<number | null>(null);
  const lastDetectedAtRef = useRef<number>(0);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (ctxRef.current && ctxRef.current.state !== 'closed') {
      void ctxRef.current.close();
    }
    ctxRef.current = null;
    analyserRef.current = null;
    bufferRef.current = null;

    recentFreqsRef.current = [];
    smoothedFreqRef.current = null;
    lastDetectedAtRef.current = 0;

    setIsListening(false);
    setNote(null);
    setIsHolding(false);
    setSignalLevel(0);
  }, []);

  const start = useCallback(async () => {
    setError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('無法存取麥克風。請確認使用 HTTPS 網址並以現代瀏覽器開啟。');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      // 4096 samples at 48kHz (~85ms) gives accurate low-end pitch down to ~55Hz (Drop D / 7-string)
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);

      ctxRef.current = ctx;
      streamRef.current = stream;
      analyserRef.current = analyser;
      bufferRef.current = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      recentFreqsRef.current = [];
      smoothedFreqRef.current = null;
      lastDetectedAtRef.current = 0;

      setIsListening(true);

      let lastUiUpdate = 0;

      const loop = (now: number) => {
        rafRef.current = requestAnimationFrame(loop);

        const activeAnalyser = analyserRef.current;
        const activeBuffer = bufferRef.current;
        const activeCtx = ctxRef.current;
        if (!activeAnalyser || !activeBuffer || !activeCtx) return;

        // Throttle pitch analysis to ~30fps for smooth display and low phone battery usage
        if (now - lastUiUpdate < 32) return;
        lastUiUpdate = now;

        if (pausedRef.current) {
          setSignalLevel(0);
          return;
        }

        activeAnalyser.getFloatTimeDomainData(activeBuffer);

        const result = detectPitchYIN(activeBuffer, activeCtx.sampleRate, {
          minFreq: 55,
          maxFreq: 1400,
          threshold: 0.15,
          minRms: 0.006,
        });

        if (result) {
          lastDetectedAtRef.current = now;
          const normalizedLevel = Math.min(1, result.rms * 7.5);
          setSignalLevel(normalizedLevel);

          const recent = recentFreqsRef.current;
          recent.push(result.frequency);
          if (recent.length > 5) {
            recent.shift();
          }

          // Median filter suppresses single-frame harmonic jumps
          const medianFreq = recent.length >= 3 ? getMedian(recent) : result.frequency;

          // Adaptive EMA: snap quickly when switching strings, smooth gently when fine-tuning
          if (smoothedFreqRef.current === null) {
            smoothedFreqRef.current = medianFreq;
          } else {
            const centJump = Math.abs(1200 * Math.log2(medianFreq / smoothedFreqRef.current));
            const alpha = centJump > 45 ? 0.65 : 0.28;
            smoothedFreqRef.current =
              smoothedFreqRef.current * (1 - alpha) + medianFreq * alpha;
          }

          const noteInfo = frequencyToNote(
            smoothedFreqRef.current,
            a4Ref.current,
            preferFlatRef.current
          );
          setNote(noteInfo);
          setIsHolding(false);
        } else {
          setSignalLevel((prev) => (prev > 0.02 ? prev * 0.7 : 0));

          const elapsed = now - lastDetectedAtRef.current;
          if (lastDetectedAtRef.current > 0 && elapsed < 1800) {
            if (elapsed > 280) {
              setIsHolding(true);
            }
          } else if (lastDetectedAtRef.current > 0) {
            recentFreqsRef.current = [];
            smoothedFreqRef.current = null;
            setNote(null);
            setIsHolding(false);
          }
        }
      };

      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      stop();
      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          setError('麥克風權限被拒絕，請在瀏覽器設定中允許麥克風存取。');
          return;
        }
        if (err.name === 'NotFoundError') {
          setError('找不到可用的麥克風裝置。');
          return;
        }
      }
      setError('無法啟動收音，請確認裝置麥克風正常且使用 HTTPS 連線。');
    }
  }, [stop]);

  const toggle = useCallback(async () => {
    if (isListening) {
      stop();
    } else {
      await start();
    }
  }, [isListening, start, stop]);

  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  return {
    isListening,
    note,
    isHolding,
    signalLevel,
    error,
    start,
    stop,
    toggle,
  };
}
