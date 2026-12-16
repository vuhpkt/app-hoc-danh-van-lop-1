import React, { useState } from 'react';
import { X, Volume2, Play } from 'lucide-react';
import { Token } from '../../types/index.ts';
import { componentKey } from '../../core/audio/AudioLibrary.ts';
import { LessonPlayer } from '../../core/audio/LessonPlayer.ts';
import { audioManager } from '../../core/audio/AudioManager.ts';
import { PENDING_COMPONENT_KEYS } from '../../core/audio/pendingKeys.ts';
import { getToneAriaLabel, getToneGlyphForStep } from '../../core/parser/toneDisplay.ts';
import { ToneMarkGlyph } from './ToneMarkGlyph.tsx';

interface PhonicsBadgeModalProps {
  token: Token | null;
  speed?: number;
  onClose: () => void;
}

export const PhonicsBadgeModal: React.FC<PhonicsBadgeModalProps> = ({ token, speed = 1.0, onClose }) => {
  const [activeStepIdx, setActiveStepIdx] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [audioError, setAudioError] = useState(false);

  if (!token || !token.phonics) return null;

  const phonics = token.phonics;

  const reportAudioError = () => setAudioError(true);
  const reset = () => {
    setIsPlaying(false);
    setActiveStepIdx(-1);
    setAudioError(false);
  };

  const handlePlaySpelling = () => {
    setIsPlaying(true);
    setAudioError(false);
    LessonPlayer.playLesson([{ text: phonics.clean, breakdown: phonics }], true, speed,
      (_word, step) => setActiveStepIdx(step),
      () => {
        setActiveStepIdx(-1);
        setIsPlaying(false);
        audioManager.playSuccessChime();
      },
      reportAudioError,
    );
  };

  const handlePlaySingleSegment = (segment: string, component = true) => {
    reset();
    LessonPlayer.playSample(segment, speed, { component }, undefined, reportAudioError);
  };

  const handlePlayFluent = () => handlePlaySingleSegment(phonics.clean, false);
  const handlePlayFormulaStep = (step: number) => {
    reset();
    LessonPlayer.playSingleStep(phonics, step, speed, undefined, reportAudioError);
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/40 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-stone-200 overflow-hidden space-y-5 p-6 sm:p-7 animate-scaleUp relative">
        {/* Nút đóng */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng bảng bóc tách ngữ âm"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition-all cursor-pointer active:scale-90"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Tiêu đề & Từ phóng to */}
        <div className="text-center space-y-1.5 pt-1">
          <span className="inline-flex items-center text-[11px] font-black uppercase tracking-wider text-amber-800 bg-amber-50 px-3 py-0.5 rounded-full border border-amber-200/80">
            <span>Cấu tạo tiếng</span>
          </span>

          <h2 className="text-5xl sm:text-6xl font-black text-stone-900 tracking-tight">
            {phonics.clean}
          </h2>

          <p className="text-xs text-stone-400 font-bold">
            Chạm vào từng phần để nghe phát âm riêng
          </p>
        </div>

        {/* 3 HUY HIỆU MÀU PASTEL: ÂM ĐẦU - VẦN - THANH */}
        <div className="grid grid-cols-3 gap-2.5">
          {/* Huy hiệu Âm đầu (Xanh pastel) */}
          <button
            type="button"
            onClick={() =>
              handlePlaySingleSegment(phonics.initialConsonant || phonics.clean, Boolean(phonics.initialConsonant))
            }
            className="flex flex-col items-center justify-center p-3 rounded-2xl bg-sky-50/80 hover:bg-sky-100/80 border border-sky-200 text-sky-950 transition-all cursor-pointer active:scale-95 group shadow-2xs"
          >
            <span className="text-[10px] font-bold text-sky-600 uppercase tracking-wider">
              Âm đầu
            </span>
            <span className="text-2xl font-black mt-0.5 group-hover:scale-105 transition-transform">
              {phonics.initialConsonant || '—'}
            </span>
            <Volume2 className="w-3.5 h-3.5 text-sky-500 mt-0.5 opacity-60 group-hover:opacity-100" />
          </button>

          {/* Huy hiệu Vần (Vàng mơ pastel) */}
          {(() => {
            const rimeKey = componentKey(phonics.rime);
            const isRimePending = Boolean(rimeKey && PENDING_COMPONENT_KEYS.has(rimeKey));
            return (
              <button
                type="button"
                disabled={isRimePending}
                title={isRimePending ? 'Chờ bổ sung âm thanh' : undefined}
                onClick={() => handlePlaySingleSegment(phonics.rime)}
                className={`flex flex-col items-center justify-center p-3 rounded-2xl border transition-all group shadow-2xs ${
                  isRimePending
                    ? 'bg-amber-50/40 border-amber-200/70 text-amber-800/75 cursor-not-allowed opacity-75'
                    : 'bg-amber-50/80 hover:bg-amber-100/80 border-amber-200 text-amber-950 cursor-pointer active:scale-95'
                }`}
              >
                <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                  Vần
                </span>
                <span className="text-2xl font-black mt-0.5 group-hover:scale-105 transition-transform">
                  {phonics.rime}
                </span>
                {isRimePending ? (
                  <span className="text-[9px] font-bold text-amber-700 mt-0.5 leading-tight">
                    Chờ bổ sung âm thanh
                  </span>
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-amber-500 mt-0.5 opacity-60 group-hover:opacity-100" />
                )}
              </button>
            );
          })()}

          {/* Huy hiệu Dấu thanh (Hồng phấn pastel) */}
          <button
            type="button"
            onClick={() => handlePlaySingleSegment(phonics.toneName)}
            aria-label={phonics.tone !== 'ngang' ? getToneAriaLabel(phonics.tone) : 'Thanh ngang'}
            className="flex flex-col items-center justify-center p-3 rounded-2xl bg-rose-50/80 hover:bg-rose-100/80 border border-rose-200 text-rose-950 transition-all cursor-pointer active:scale-95 group shadow-2xs"
          >
            <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">
              Thanh
            </span>
            {phonics.tone !== 'ngang' ? (
              <ToneMarkGlyph tone={phonics.tone} className="w-7 h-7 mt-0.5 group-hover:scale-105 transition-transform" />
            ) : (
              <span className="text-2xl font-black mt-0.5 group-hover:scale-105 transition-transform">
                —
              </span>
            )}
            <Volume2 className="w-3.5 h-3.5 text-rose-500 mt-0.5 opacity-60 group-hover:opacity-100" />
          </button>
        </div>

        {/* QUY TRÌNH ĐÁNH VẦN TỪNG BƯỚC */}
        <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-stone-700">
              Các bước đánh vần:
            </span>
            <span className="text-[11px] font-bold text-stone-400">
              {phonics.spellingFormula.length} bước
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {phonics.spellingFormula.map((step, idx) => {
              const isCurrent = activeStepIdx === idx;
              const resolvedKey = componentKey(step);
              const isPending = Boolean(resolvedKey && PENDING_COMPONENT_KEYS.has(resolvedKey));
              const toneGlyph = getToneGlyphForStep(phonics, idx, step);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isPending}
                  title={isPending ? 'Chờ bổ sung âm thanh' : undefined}
                  aria-label={toneGlyph ? getToneAriaLabel(toneGlyph) : undefined}
                  onClick={() => handlePlayFormulaStep(idx)}
                  className={`inline-flex items-center justify-center px-3 py-1.5 rounded-xl font-black text-sm transition-all ${
                    isPending
                      ? 'bg-amber-50 text-amber-700 border border-amber-200 cursor-not-allowed opacity-80'
                      : isCurrent
                      ? 'cursor-pointer bg-amber-400 text-stone-950 scale-105 shadow-2xs ring-2 ring-amber-300'
                      : 'cursor-pointer bg-white text-stone-800 border border-stone-200 hover:border-amber-300 hover:bg-amber-50/50'
                  }`}
                >
                  {toneGlyph ? (
                    <ToneMarkGlyph tone={toneGlyph} className="w-5 h-5" />
                  ) : (
                    <span>{step}</span>
                  )}
                  {isPending && (
                    <span className="ml-1 text-[10px] font-bold text-amber-700">(Chờ bổ sung âm thanh)</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {audioError && <p role="status" className="text-sm text-rose-700">Không mở được mẫu âm. Hãy thử lại.</p>}

        {/* 2 NÚT HÀNH ĐỘNG PHÁT ÂM */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={handlePlaySpelling}
            disabled={isPlaying}
            className={`flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl font-black text-xs sm:text-sm text-white shadow-2xs transition-all cursor-pointer ${
              isPlaying
                ? 'bg-stone-400 cursor-not-allowed'
                : 'bg-stone-900 hover:bg-stone-800 active:scale-95'
            }`}
          >
            <Play className={`w-3.5 h-3.5 fill-white ${isPlaying ? 'animate-spin' : ''}`} />
            <span>Phát Đánh Vần</span>
          </button>

          <button
            type="button"
            onClick={handlePlayFluent}
            className="flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl font-black text-xs sm:text-sm text-white bg-amber-500 hover:bg-amber-600 shadow-2xs transition-all cursor-pointer active:scale-95"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Đọc Trơn</span>
          </button>
        </div>
      </div>
    </div>
  );
};
