import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioWaveform, Timer } from 'lucide-react';
import { midiToFrequency, type TuningPresetId } from './audio/pitchDetector';
import { ToneGenerator } from './audio/toneGenerator';
import { useTuner } from './hooks/useTuner';
import { useMetronome } from './hooks/useMetronome';
import { useWakeLock } from './hooks/useWakeLock';
import { TunerView } from './components/TunerView';
import { MetronomeView } from './components/MetronomeView';

type Tab = 'tuner' | 'metronome';

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('tuner');
  const [a4Hz, setA4Hz] = useState<number>(440);
  const [presetId, setPresetId] = useState<TuningPresetId>('guitar-standard');
  const [playingToneMidi, setPlayingToneMidi] = useState<number | null>(null);

  const toneGenRef = useRef<ToneGenerator | null>(null);

  const tuner = useTuner({
    a4Hz,
    preferFlat: presetId === 'guitar-eb',
    paused: playingToneMidi !== null,
  });

  const metronome = useMetronome();

  // Keep phone screen awake while tuner or metronome is running
  useWakeLock(tuner.isListening || metronome.isPlaying || playingToneMidi !== null);

  useEffect(() => {
    const gen = new ToneGenerator();
    toneGenRef.current = gen;
    return () => {
      gen.dispose();
      toneGenRef.current = null;
    };
  }, []);

  // Update active reference tone frequency smoothly when A4 calibration changes
  useEffect(() => {
    if (playingToneMidi !== null && toneGenRef.current) {
      toneGenRef.current.updateFrequency(midiToFrequency(playingToneMidi, a4Hz));
    }
  }, [a4Hz, playingToneMidi]);

  const stopTone = useCallback(() => {
    toneGenRef.current?.stop();
    setPlayingToneMidi(null);
  }, []);

  const handleToggleTone = useCallback(
    (midi: number) => {
      if (playingToneMidi === midi) {
        stopTone();
        return;
      }
      const freq = midiToFrequency(midi, a4Hz);
      toneGenRef.current?.play(freq);
      setPlayingToneMidi(midi);
    },
    [a4Hz, playingToneMidi, stopTone]
  );

  const handleChangePreset = useCallback(
    (nextPreset: TuningPresetId) => {
      stopTone();
      setPresetId(nextPreset);
    },
    [stopTone]
  );

  // Cleanly stop audio resources when switching tabs so iOS audio routing stays loud & crisp
  const handleSwitchTab = useCallback(
    (nextTab: Tab) => {
      if (nextTab === activeTab) return;
      if (nextTab === 'metronome') {
        tuner.stop();
        stopTone();
      } else {
        metronome.stop();
      }
      setActiveTab(nextTab);
    },
    [activeTab, metronome, stopTone, tuner]
  );

  return (
    <div className="mx-auto flex h-dvh w-full max-w-md flex-col px-5 pt-4 pb-5">
      {/* Top Segmented Switcher */}
      <header className="mb-4 flex items-center justify-center">
        <nav className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-zinc-900 p-1 ring-1 ring-zinc-800">
          <button
            type="button"
            onClick={() => handleSwitchTab('tuner')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all ${
              activeTab === 'tuner'
                ? 'bg-zinc-800 text-zinc-100 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <AudioWaveform className="h-4 w-4" />
            <span>調音器</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchTab('metronome')}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all ${
              activeTab === 'metronome'
                ? 'bg-zinc-800 text-zinc-100 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Timer className="h-4 w-4" />
            <span>節拍器</span>
          </button>
        </nav>
      </header>

      {/* Active View */}
      <main className="flex flex-1 flex-col overflow-hidden">
        {activeTab === 'tuner' ? (
          <TunerView
            tuner={tuner}
            a4Hz={a4Hz}
            onChangeA4={setA4Hz}
            presetId={presetId}
            onChangePreset={handleChangePreset}
            playingToneMidi={playingToneMidi}
            onToggleTone={handleToggleTone}
          />
        ) : (
          <MetronomeView metronome={metronome} />
        )}
      </main>
    </div>
  );
}

export default App;
