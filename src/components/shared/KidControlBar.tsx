import React, { useState, useRef, useEffect } from 'react';
import { Play, Square, RotateCcw, Volume2, Type, Gauge, Minus, Plus, Check } from 'lucide-react';
import { ReadingMode } from '../../types/index.ts';
import { PLAYBACK_SPEED_LEVELS, AudioDspProcessor } from '../../core/audio/AudioDspProcessor.ts';

interface KidControlBarProps {
  isPlaying: boolean;
  readingMode: ReadingMode;
  speed: number;
  onTogglePlay: () => void;
  onReset: () => void;
  onModeChange: (mode: ReadingMode) => void;
  onSpeedChange: (speed: number) => void;
}

const SPEED_DESCRIPTIONS: Record<number, string> = {
  0.5: 'Rất chậm',
  0.6: 'Chậm rõ',
  0.7: 'Hơi chậm',
  0.8: 'Vừa phải',
  0.9: 'Gần chuẩn',
  1.0: 'Chuẩn',
  1.1: 'Hơi nhanh',
  1.2: 'Nhanh',
};

export const KidControlBar: React.FC<KidControlBarProps> = ({
  isPlaying,
  readingMode,
  speed,
  onTogglePlay,
  onReset,
  onModeChange,
  onSpeedChange,
}) => {
  const [isSpeedMenuOpen, setIsSpeedMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const normalizedSpeed = AudioDspProcessor.normalizePlaybackSpeed(speed);
  const currentIdx = PLAYBACK_SPEED_LEVELS.findIndex(
    (lvl) => Math.abs(lvl - normalizedSpeed) < 0.01
  );
  const canDecrease = currentIdx > 0;
  const canIncrease = currentIdx >= 0 && currentIdx < PLAYBACK_SPEED_LEVELS.length - 1;

  useEffect(() => {
    if (!isSpeedMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setIsSpeedMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isSpeedMenuOpen]);

  const handleStepSpeed = (delta: number) => {
    const nextSpeed = AudioDspProcessor.normalizePlaybackSpeed(normalizedSpeed + delta);
    if (Math.abs(nextSpeed - normalizedSpeed) > 0.001) {
      onSpeedChange(nextSpeed);
    }
  };

  return (
    <div className="bg-white/95 backdrop-blur-md rounded-2xl sm:rounded-3xl p-2.5 sm:p-3.5 shadow-md border border-stone-200/90 flex flex-wrap items-center justify-between gap-3 transition-all">
      {/* 1. NÚT PLAY / DỪNG CHỦ ĐẠO */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onTogglePlay}
          className={`flex items-center gap-2 px-5 sm:px-7 py-2.5 sm:py-3 rounded-xl sm:rounded-2xl font-black text-sm sm:text-base text-white shadow-sm transition-all cursor-pointer active:scale-95 ${
            isPlaying
              ? 'bg-rose-500 hover:bg-rose-600 ring-2 ring-rose-200'
              : 'bg-amber-500 hover:bg-amber-600 ring-2 ring-amber-200/80 hover:shadow-md'
          }`}
        >
          {isPlaying ? (
            <>
              <Square className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
              <span>Dừng lại</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-white" />
              <span>Đọc cho bé nghe</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onReset}
          className="p-2.5 sm:p-3 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-stone-600 transition-all cursor-pointer active:scale-90"
          title="Đọc lại từ đầu"
          aria-label="Đọc lại từ đầu"
        >
          <RotateCcw className="w-4 h-4 text-stone-500" />
        </button>
      </div>

      {/* 2. CHỌN CHẾ ĐỘ: ĐỌC TRƠN / ĐÁNH VẦN (CAPSULE SWITCH) */}
      <div className="flex items-center bg-stone-100/90 p-1 rounded-xl sm:rounded-2xl border border-stone-200/70 text-xs font-bold">
        <button
          type="button"
          onClick={() => onModeChange('fluent')}
          className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg sm:rounded-xl text-xs sm:text-sm transition-all cursor-pointer ${
            readingMode === 'fluent'
              ? 'bg-white text-stone-900 font-black shadow-2xs'
              : 'text-stone-500 hover:text-stone-800'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5 text-stone-600" />
          <span>Đọc trơn</span>
        </button>

        <button
          type="button"
          onClick={() => onModeChange('spelling')}
          className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg sm:rounded-xl text-xs sm:text-sm transition-all cursor-pointer ${
            readingMode === 'spelling'
              ? 'bg-white text-stone-900 font-black shadow-2xs'
              : 'text-stone-500 hover:text-stone-800'
          }`}
        >
          <Type className="w-3.5 h-3.5 text-amber-600" />
          <span>Đánh vần</span>
        </button>
      </div>

      {/* 3. CỤM TỐC ĐỘ KIỂU YOUTUBE: [-] [0.5x .. 1.2x Popup] [+] */}
      <div
        ref={menuContainerRef}
        className="relative flex items-center gap-1 bg-stone-100/90 p-1 rounded-xl sm:rounded-2xl border border-stone-200/70 text-xs font-bold"
      >
        <button
          type="button"
          onClick={() => handleStepSpeed(-0.1)}
          disabled={!canDecrease}
          aria-label="Giảm tốc độ đọc"
          title="Giảm tốc độ đọc (-0.1x)"
          className={`p-1.5 sm:p-2 rounded-lg sm:rounded-xl transition-all ${
            canDecrease
              ? 'text-stone-700 hover:bg-white hover:text-stone-950 hover:shadow-2xs cursor-pointer active:scale-90'
              : 'text-stone-300 cursor-not-allowed'
          }`}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          data-testid="speed-menu-trigger"
          onClick={() => setIsSpeedMenuOpen((prev) => !prev)}
          title="Chọn tốc độ đọc (0.5x đến 1.2x)"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg sm:rounded-xl bg-amber-400 hover:bg-amber-500/90 text-stone-950 font-black shadow-2xs transition-all cursor-pointer active:scale-95 min-w-[76px] justify-center"
        >
          <Gauge className="w-3.5 h-3.5 shrink-0" />
          <span>{normalizedSpeed.toFixed(1)}x</span>
        </button>

        <button
          type="button"
          onClick={() => handleStepSpeed(0.1)}
          disabled={!canIncrease}
          aria-label="Tăng tốc độ đọc"
          title="Tăng tốc độ đọc (+0.1x)"
          className={`p-1.5 sm:p-2 rounded-lg sm:rounded-xl transition-all ${
            canIncrease
              ? 'text-stone-700 hover:bg-white hover:text-stone-950 hover:shadow-2xs cursor-pointer active:scale-90'
              : 'text-stone-300 cursor-not-allowed'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>

        {/* MENU POPUP CHỌN 8 MỨC TỐC ĐỘ KIỂU YOUTUBE */}
        {isSpeedMenuOpen && (
          <div
            data-testid="speed-popup-menu"
            className="absolute right-0 bottom-full mb-2 z-40 w-44 bg-white border border-stone-200 rounded-2xl shadow-xl p-1.5 space-y-0.5 animate-fadeIn"
          >
            <div className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-stone-400 border-b border-stone-100">
              Tốc độ đọc
            </div>
            {PLAYBACK_SPEED_LEVELS.map((lvl) => {
              const isSelected = Math.abs(lvl - normalizedSpeed) < 0.01;
              return (
                <button
                  key={lvl}
                  type="button"
                  data-testid={`speed-option-${lvl.toFixed(1)}`}
                  onClick={() => {
                    onSpeedChange(lvl);
                    setIsSpeedMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-amber-100/90 text-stone-950 font-black'
                      : 'text-stone-700 hover:bg-stone-100 font-bold'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-7 text-left">{lvl.toFixed(1)}x</span>
                    <span className="text-[11px] text-stone-500 font-medium">
                      {SPEED_DESCRIPTIONS[lvl] || ''}
                    </span>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
