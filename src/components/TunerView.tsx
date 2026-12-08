import { Mic, MicOff, Volume2, VolumeX, Minus, Plus } from 'lucide-react';
import {
  TUNING_PRESETS,
  findClosestString,
  midiToFrequency,
  type TuningPresetId,
} from '../audio/pitchDetector';
import type { UseTunerReturn } from '../hooks/useTuner';

interface TunerViewProps {
  tuner: UseTunerReturn;
  a4Hz: number;
  onChangeA4: (nextHz: number) => void;
  presetId: TuningPresetId;
  onChangePreset: (nextPreset: TuningPresetId) => void;
  playingToneMidi: number | null;
  onToggleTone: (midi: number) => void;
}

const MIN_A4 = 432;
const MAX_A4 = 445;

export function TunerView({
  tuner,
  a4Hz,
  onChangeA4,
  presetId,
  onChangePreset,
  playingToneMidi,
  onToggleTone,
}: TunerViewProps) {
  const preset = TUNING_PRESETS.find((p) => p.id === presetId) ?? TUNING_PRESETS[0];
  const { isListening, note, isHolding, signalLevel, error, toggle } = tuner;

  const isTonePlaying = playingToneMidi !== null;
  const activeNote = !isTonePlaying ? note : null;

  const cents = activeNote ? Math.max(-50, Math.min(50, activeNote.cents)) : 0;
  const absCents = Math.abs(cents);
  const isInTune = activeNote !== null && absCents <= 4;
  const isClose = activeNote !== null && absCents > 4 && absCents <= 15;

  const closestString =
    activeNote && preset.strings.length > 0
      ? findClosestString(activeNote.frequency, preset.strings, a4Hz)
      : null;

  // Needle angle from -60 deg (-50 cents) to +60 deg (+50 cents)
  const needleAngle = activeNote ? (cents / 50) * 60 : 0;

  // Color palette based on tuning accuracy
  const accentTextColor = isInTune
    ? 'text-emerald-400'
    : isClose
      ? 'text-amber-400'
      : activeNote
        ? 'text-rose-400'
        : 'text-zinc-600';

  const needleColor = isInTune
    ? '#34d399'
    : isClose
      ? '#fbbf24'
      : activeNote
        ? '#fb7185'
        : '#52525b';

  const directionLabel = !activeNote
    ? isTonePlaying
      ? '參考音播放中'
      : isListening
        ? '請撥弦或發聲…'
        : '點擊下方開始調音'
    : isInTune
      ? '音準準確'
      : cents < 0
        ? '偏低 · 調緊'
        : '偏高 · 調鬆';

  const playingStringLabel =
    playingToneMidi !== null
      ? (preset.strings.find((s) => s.midi === playingToneMidi)?.label ??
        (playingToneMidi === 69 ? 'A4' : `MIDI ${playingToneMidi}`))
      : null;

  const ticks = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];

  return (
    <div className="flex flex-1 flex-col justify-between gap-4">
      {/* Tuning Mode Pill Bar */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-zinc-900/90 p-1.5 ring-1 ring-zinc-800/80">
        {TUNING_PRESETS.map((item) => {
          const selected = item.id === presetId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangePreset(item.id)}
              className={`rounded-xl py-2 text-xs font-medium transition-colors ${
                selected
                  ? 'bg-zinc-100 text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.shortName}
            </button>
          );
        })}
      </div>

      {/* Main Pitch Gauge + Note Readout */}
      <div className="relative flex flex-1 flex-col items-center justify-center py-2">
        {/* Subtle ambient glow when in tune */}
        <div
          className={`pointer-events-none absolute h-52 w-52 rounded-full blur-3xl transition-opacity duration-300 ${
            isInTune && !isHolding ? 'bg-emerald-500/20 opacity-100' : 'opacity-0'
          }`}
        />

        {/* Semicircular Cent Gauge */}
        <div className="relative w-full max-w-[300px]">
          <svg viewBox="0 0 260 135" className="w-full overflow-visible">
            {/* Background arc */}
            <path
              d="M 26 122 A 108 108 0 0 1 234 122"
              fill="none"
              stroke="#27272a"
              strokeWidth="4"
              strokeLinecap="round"
            />

            {/* In-tune center zone arc */}
            <path
              d="M 118 15 A 108 108 0 0 1 142 15"
              fill="none"
              stroke={isInTune ? '#10b981' : '#3f3f46'}
              strokeWidth="5"
              strokeLinecap="round"
              className="transition-colors duration-150"
            />

            {/* Tick marks */}
            {ticks.map((tick) => {
              const angleRad = (((tick / 50) * 60 - 90) * Math.PI) / 180;
              const isCenter = tick === 0;
              const isMajor = tick % 25 === 0 || isCenter;
              const rOuter = 108;
              const rInner = isCenter ? 90 : isMajor ? 95 : 100;
              const cx = 130;
              const cy = 122;

              const x1 = cx + rOuter * Math.cos(angleRad);
              const y1 = cy + rOuter * Math.sin(angleRad);
              const x2 = cx + rInner * Math.cos(angleRad);
              const y2 = cy + rInner * Math.sin(angleRad);

              return (
                <line
                  key={tick}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={isCenter ? (isInTune ? '#34d399' : '#71717a') : '#3f3f46'}
                  strokeWidth={isCenter ? 2.5 : 1.5}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Flat / Sharp symbols */}
            <text x="16" y="125" fill="#71717a" fontSize="13" fontWeight="600">
              ♭
            </text>
            <text x="236" y="125" fill="#71717a" fontSize="13" fontWeight="600">
              ♯
            </text>

            {/* Rotating Needle */}
            <g
              transform={`rotate(${needleAngle} 130 122)`}
              className="transition-transform duration-100 ease-out"
            >
              <line
                x1="130"
                y1="118"
                x2="130"
                y2="24"
                stroke={needleColor}
                strokeWidth="3"
                strokeLinecap="round"
                opacity={activeNote ? (isHolding ? 0.45 : 1) : 0.25}
              />
              <circle
                cx="130"
                cy="24"
                r="4.5"
                fill={needleColor}
                opacity={activeNote ? (isHolding ? 0.45 : 1) : 0.25}
              />
            </g>

            {/* Pivot dot */}
            <circle cx="130" cy="122" r="5" fill="#27272a" stroke="#52525b" strokeWidth="2" />
          </svg>
        </div>

        {/* Large Note Display */}
        <div
          className={`-mt-2 flex flex-col items-center transition-opacity duration-200 ${
            isHolding ? 'opacity-50' : 'opacity-100'
          }`}
        >
          {isTonePlaying && playingToneMidi !== null ? (
            <div className="flex flex-col items-center">
              <div className="flex items-baseline gap-1 text-emerald-400">
                <span className="text-7xl font-semibold tracking-tight">{playingStringLabel}</span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm text-zinc-400 tabular-nums">
                <Volume2 className="h-4 w-4 text-emerald-400" />
                <span>{midiToFrequency(playingToneMidi, a4Hz).toFixed(1)} Hz</span>
              </div>
            </div>
          ) : (
            <>
              <div className={`flex items-baseline justify-center ${accentTextColor}`}>
                <span className="text-[84px] leading-none font-semibold tracking-tight tabular-nums">
                  {activeNote ? activeNote.noteName : '—'}
                </span>
                {activeNote?.accidental && (
                  <span className="-ml-0.5 self-start pt-2 text-3xl font-medium">
                    {activeNote.accidental}
                  </span>
                )}
                {activeNote && (
                  <span className="ml-1 text-2xl font-medium text-zinc-500 tabular-nums">
                    {activeNote.octave}
                  </span>
                )}
              </div>

              {/* Status & Frequency Row */}
              <div className="mt-3 flex flex-col items-center gap-1">
                <span
                  className={`text-sm font-medium ${
                    isInTune
                      ? 'text-emerald-400'
                      : activeNote
                        ? 'text-zinc-200'
                        : 'text-zinc-500'
                  }`}
                >
                  {directionLabel}
                </span>

                <div className="flex h-5 items-center gap-3 text-xs text-zinc-500 tabular-nums">
                  {activeNote ? (
                    <>
                      <span>
                        {activeNote.cents > 0 ? `+${activeNote.cents}` : activeNote.cents} ¢
                      </span>
                      <span className="text-zinc-700">|</span>
                      <span>{activeNote.frequency.toFixed(1)} Hz</span>
                    </>
                  ) : (
                    <span>A4 = {a4Hz} Hz</span>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Guitar Strings / Reference Tone Selector */}
      {preset.strings.length > 0 ? (
        <div className="flex flex-col items-center gap-2">
          <div className="grid w-full grid-cols-6 gap-2">
            {preset.strings.map((s) => {
              const isClosest =
                !isTonePlaying && closestString?.target.stringNumber === s.stringNumber;
              const isStringInTune =
                isClosest && closestString !== null && Math.abs(closestString.centsDiff) <= 4;
              const isPlayingThis = playingToneMidi === s.midi;

              return (
                <button
                  key={s.stringNumber}
                  type="button"
                  onClick={() => onToggleTone(s.midi)}
                  className={`flex flex-col items-center justify-center rounded-2xl py-2.5 transition-all active:scale-95 ${
                    isPlayingThis
                      ? 'bg-emerald-500/20 text-emerald-300 ring-2 ring-emerald-400'
                      : isStringInTune
                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/70'
                        : isClosest
                          ? 'bg-zinc-800 text-zinc-100 ring-1 ring-zinc-500'
                          : 'bg-zinc-900/90 text-zinc-400 ring-1 ring-zinc-800 hover:bg-zinc-800/80'
                  }`}
                >
                  <span className="text-[10px] text-zinc-500">{s.stringNumber}弦</span>
                  <span className="mt-0.5 text-base font-semibold leading-tight">
                    {s.noteDisplay}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-zinc-500">
            {isTonePlaying ? '再次點擊可停止參考音' : '點擊任一弦可播放參考音'}
          </span>
        </div>
      ) : (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => onToggleTone(69)}
            className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-all active:scale-95 ${
              playingToneMidi === 69
                ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400'
                : 'bg-zinc-900 text-zinc-300 ring-1 ring-zinc-800 hover:bg-zinc-800'
            }`}
          >
            {playingToneMidi === 69 ? (
              <>
                <VolumeX className="h-4 w-4" />
                停止 A4 參考音 ({a4Hz} Hz)
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" />
                播放 A4 參考音 ({a4Hz} Hz)
              </>
            )}
          </button>
        </div>
      )}

      {/* Bottom Mic Action + A4 Calibration */}
      <div className="flex flex-col gap-3">
        {error && (
          <div className="rounded-xl bg-rose-500/10 px-3.5 py-2.5 text-center text-xs text-rose-300 ring-1 ring-rose-500/30">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => void toggle()}
          className={`relative flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-2xl py-4 text-base font-semibold transition-all active:scale-[0.99] ${
            isListening
              ? 'bg-zinc-800 text-zinc-100 ring-1 ring-zinc-700'
              : 'bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400'
          }`}
        >
          {/* Subtle live signal level bar along the bottom edge */}
          {isListening && (
            <span
              className="pointer-events-none absolute bottom-0 left-0 h-1 bg-emerald-400 transition-all duration-75"
              style={{ width: `${Math.round(signalLevel * 100)}%` }}
            />
          )}

          {isListening ? (
            <>
              <MicOff className="h-5 w-5 text-zinc-300" />
              <span>停止收音</span>
            </>
          ) : (
            <>
              <Mic className="h-5 w-5" />
              <span>開始調音</span>
            </>
          )}
        </button>

        {/* Minimal A4 Reference Pitch Calibration */}
        <div className="flex items-center justify-between rounded-xl bg-zinc-900/70 px-3.5 py-2 ring-1 ring-zinc-800/70">
          <span className="text-xs text-zinc-400">基準音 A4</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeA4(Math.max(MIN_A4, a4Hz - 1))}
              disabled={a4Hz <= MIN_A4}
              aria-label="降低基準音頻率"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800 text-zinc-200 transition active:scale-95 disabled:opacity-30"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => onChangeA4(440)}
              title="點擊重設為 440 Hz"
              className="min-w-[68px] text-center text-sm font-medium text-zinc-200 tabular-nums"
            >
              {a4Hz} Hz
            </button>

            <button
              type="button"
              onClick={() => onChangeA4(Math.min(MAX_A4, a4Hz + 1))}
              disabled={a4Hz >= MAX_A4}
              aria-label="提高基準音頻率"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800 text-zinc-200 transition active:scale-95 disabled:opacity-30"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
