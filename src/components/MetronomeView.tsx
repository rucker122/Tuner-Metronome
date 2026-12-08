import { Minus, Plus, Play, Square, Hand } from 'lucide-react';
import type { MetronomeSound } from '../audio/metronomeEngine';
import { MAX_BPM, MIN_BPM, type UseMetronomeReturn } from '../hooks/useMetronome';

interface MetronomeViewProps {
  metronome: UseMetronomeReturn;
}

const TIME_SIGNATURES = [
  { beats: 2, label: '2/4' },
  { beats: 3, label: '3/4' },
  { beats: 4, label: '4/4' },
  { beats: 6, label: '6/8' },
];

const SOUND_OPTIONS: { id: MetronomeSound; label: string }[] = [
  { id: 'woodblock', label: '木魚' },
  { id: 'click', label: '滴答' },
  { id: 'beep', label: '電子' },
];

export function MetronomeView({ metronome }: MetronomeViewProps) {
  const {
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
    toggle,
    tapTempo,
  } = metronome;

  return (
    <div className="flex flex-1 flex-col justify-between gap-5">
      {/* Beat Indicator Dots */}
      <div className="flex min-h-[72px] items-center justify-center gap-3.5 pt-3">
        {Array.from({ length: beatsPerMeasure }).map((_, index) => {
          const isCurrent = isPlaying && activeBeat === index;
          const isFirstAccent = accentFirstBeat && index === 0;

          return (
            <div
              key={`${index}-${isCurrent ? beatTick : 'idle'}`}
              className={`flex flex-col items-center gap-1.5 transition-transform duration-100 ${
                isCurrent ? 'scale-125' : 'scale-100'
              }`}
            >
              <div
                className={`h-4 w-4 rounded-full transition-colors duration-75 ${
                  isCurrent
                    ? isFirstAccent
                      ? 'bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.8)]'
                      : 'bg-zinc-100 shadow-[0_0_14px_rgba(244,244,245,0.65)]'
                    : isFirstAccent
                      ? 'bg-zinc-700 ring-1 ring-emerald-500/40'
                      : 'bg-zinc-800'
                }`}
              />
              <span className="text-[10px] text-zinc-600 tabular-nums">{index + 1}</span>
            </div>
          );
        })}
      </div>

      {/* Main BPM Display + +/- Controls */}
      <div className="flex flex-col items-center gap-6">
        <div className="flex w-full items-center justify-between px-2">
          <button
            type="button"
            onClick={() => adjustBpm(-1)}
            disabled={bpm <= MIN_BPM}
            aria-label="減少 1 BPM"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 text-zinc-200 ring-1 ring-zinc-800 transition active:scale-95 active:bg-zinc-800 disabled:opacity-30"
          >
            <Minus className="h-6 w-6" />
          </button>

          <div className="flex flex-col items-center">
            <span className="text-[84px] leading-none font-semibold tracking-tight text-zinc-100 tabular-nums">
              {bpm}
            </span>
            <span className="mt-2 text-xs font-medium tracking-[0.2em] text-zinc-500">BPM</span>
          </div>

          <button
            type="button"
            onClick={() => adjustBpm(1)}
            disabled={bpm >= MAX_BPM}
            aria-label="增加 1 BPM"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-900 text-zinc-200 ring-1 ring-zinc-800 transition active:scale-95 active:bg-zinc-800 disabled:opacity-30"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>

        {/* BPM Slider */}
        <div className="flex w-full flex-col gap-2 px-1">
          <input
            type="range"
            min={MIN_BPM}
            max={MAX_BPM}
            value={bpm}
            onChange={(e) => setBpm(Number(e.target.value))}
            aria-label="設定 BPM"
            className="w-full"
          />
          <div className="flex justify-between text-[11px] text-zinc-600 tabular-nums">
            <span>{MIN_BPM}</span>
            <span>120</span>
            <span>{MAX_BPM}</span>
          </div>
        </div>
      </div>

      {/* Time Signature + Sound Options */}
      <div className="flex flex-col gap-2.5">
        {/* Time Signature */}
        <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-zinc-900/90 p-1.5 ring-1 ring-zinc-800/80">
          {TIME_SIGNATURES.map((sig) => {
            const active = beatsPerMeasure === sig.beats;
            return (
              <button
                key={sig.label}
                type="button"
                onClick={() => setBeatsPerMeasure(sig.beats)}
                className={`rounded-xl py-2 text-sm font-medium tabular-nums transition-colors ${
                  active
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {sig.label}
              </button>
            );
          })}
        </div>

        {/* Sound & Accent Row */}
        <div className="flex items-center gap-2">
          <div className="grid flex-1 grid-cols-3 gap-1 rounded-2xl bg-zinc-900/90 p-1 ring-1 ring-zinc-800/80">
            {SOUND_OPTIONS.map((opt) => {
              const active = sound === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSound(opt.id)}
                  className={`rounded-xl py-2 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setAccentFirstBeat(!accentFirstBeat)}
            className={`rounded-2xl px-4 py-2.5 text-xs font-medium transition-colors ring-1 ${
              accentFirstBeat
                ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/40'
                : 'bg-zinc-900/90 text-zinc-500 ring-zinc-800/80'
            }`}
          >
            重拍 {accentFirstBeat ? '開' : '關'}
          </button>
        </div>
      </div>

      {/* Bottom Controls: Tap Tempo + Play/Stop */}
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={tapTempo}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-zinc-900 py-4 text-sm font-semibold text-zinc-200 ring-1 ring-zinc-800 transition active:scale-95 active:bg-zinc-800"
          >
            <Hand className="h-4 w-4 text-zinc-400" />
            <span>TAP</span>
          </button>

          <button
            type="button"
            onClick={toggle}
            className={`col-span-2 flex items-center justify-center gap-2.5 rounded-2xl py-4 text-base font-semibold transition-all active:scale-[0.99] ${
              isPlaying
                ? 'bg-zinc-800 text-zinc-100 ring-1 ring-zinc-700'
                : 'bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400'
            }`}
          >
            {isPlaying ? (
              <>
                <Square className="h-4 w-4 fill-current" />
                <span>停止</span>
              </>
            ) : (
              <>
                <Play className="h-5 w-5 fill-current" />
                <span>開始節拍</span>
              </>
            )}
          </button>
        </div>

        <p className="text-center text-[11px] text-zinc-600">
          iPhone 使用時請確認側邊靜音鍵已關閉
        </p>
      </div>
    </div>
  );
}
