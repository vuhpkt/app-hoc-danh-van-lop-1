import React from 'react';
import { Volume2, Sparkles, Clock } from 'lucide-react';
import { RimeItem } from '../../core/data/vietnameseAlphabet.ts';
import { PENDING_COMPONENT_KEYS } from '../../core/audio/pendingKeys.ts';

interface RimeCardProps {
  rime: RimeItem;
  isPlaying: boolean;
  activeStepIndex: number | null; // 0, 1, 2... khi đang phát chuỗi bóc tách
  onPlayRime: () => void;
  onPlayFormula: () => void;
}

export const RimeCard: React.FC<RimeCardProps> = React.memo(({
  rime,
  isPlaying,
  activeStepIndex,
  onPlayRime,
  onPlayFormula
}) => {
  // Bóc tách công thức: "a - ngờ - ang" thành các mẩu để highlight từng bước
  const formulaParts = rime.spellingFormula.split(' - ');
  const isRimePending = PENDING_COMPONENT_KEYS.has(rime.sampleKey);
  const hasPendingStep = rime.spellingSteps.some((stepKey) => PENDING_COMPONENT_KEYS.has(stepKey));

  return (
    <div
      className={`
        relative flex flex-col justify-between p-3 rounded-2xl
        transition-all duration-150 select-none
        min-w-[110px] min-h-[110px] sm:min-w-[130px] sm:min-h-[120px]
        border-2
        ${
          isRimePending
            ? 'bg-stone-50/90 border-stone-200/90 shadow-2xs opacity-85'
            : isPlaying
            ? 'bg-emerald-100/90 border-emerald-200/90 ring-2 ring-emerald-500 -translate-y-0.5 shadow-[0_5px_0_#6ee7b7]'
            : 'bg-emerald-50/70 border-emerald-200/90 shadow-[0_4px_0_#a7f3d0] hover:shadow-[0_5px_0_#6ee7b7]'
        }
      `}
    >
      {/* Top Bar: Vần to + Nút nghe trơn */}
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          disabled={isRimePending}
          onClick={() => {
            if (!isRimePending) onPlayRime();
          }}
          title={isRimePending ? 'Chờ bổ sung âm thanh' : `Bấm nghe vần "${rime.rime}"`}
          aria-label={`Vần ${rime.rime}, ${isRimePending ? 'chờ bổ sung âm thanh' : 'bấm để đọc trơn'}`}
          className={`flex items-center gap-1.5 text-left group outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg p-0.5 ${
            isRimePending ? 'cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <span
            className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${
              isRimePending
                ? 'text-stone-500'
                : 'text-emerald-950 group-hover:text-emerald-700'
            }`}
          >
            {rime.rime}
          </span>
          {!isRimePending && (
            <Volume2 className="w-4 h-4 text-emerald-600 opacity-60 group-hover:opacity-100 transition-opacity" />
          )}
        </button>

        {/* Nút Đánh Vần Mẩu (Phát chuỗi bóc tách) */}
        <button
          type="button"
          disabled={isRimePending}
          onClick={(e) => {
            e.stopPropagation();
            if (!isRimePending) onPlayFormula();
          }}
          title={
            isRimePending || hasPendingStep
              ? 'Chờ bổ sung âm thanh'
              : `Đánh vần mẩu: ${rime.spellingFormula}`
          }
          aria-label={`Đánh vần mẩu vần ${rime.rime}${isRimePending ? ' (Chờ bổ sung âm thanh)' : ''}`}
          className={`
            flex items-center justify-center gap-1 px-3 py-2 min-h-[48px] min-w-[48px] rounded-xl text-xs font-bold
            transition-all duration-150 shadow-sm outline-none
            focus-visible:ring-2 focus-visible:ring-emerald-500
            ${
              isRimePending
                ? 'bg-amber-100 text-amber-800 cursor-not-allowed opacity-80'
                : isPlaying && activeStepIndex !== null
                ? 'cursor-pointer active:scale-95 bg-amber-400 text-amber-950 scale-105 shadow-md animate-pulse'
                : 'cursor-pointer active:scale-95 bg-emerald-200/70 text-emerald-900 hover:bg-emerald-300'
            }
          `}
        >
          {isRimePending ? (
            <Clock className="w-3.5 h-3.5" />
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ghép</span>
            </>
          )}
        </button>
      </div>

      {isRimePending && (
        <div
          className="mt-1.5 inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-full bg-amber-100/90 text-amber-800 border border-amber-200 text-[10px] font-bold"
          title="Chờ bổ sung âm thanh"
        >
          <span>Chờ bổ sung âm thanh</span>
        </div>
      )}

      {/* Bottom Bar: Hiển thị công thức đánh vần với Active Step Highlight */}
      <div className="mt-2 pt-2 border-t border-emerald-200/60 flex items-center justify-center flex-wrap gap-1">
        {formulaParts.map((part, idx) => {
          const isStepActive = isPlaying && activeStepIndex === idx;
          const isLastBlended = idx === formulaParts.length - 1;
          const stepKey = rime.spellingSteps[idx];
          const isStepPending = Boolean(stepKey && PENDING_COMPONENT_KEYS.has(stepKey));

          return (
            <React.Fragment key={`${rime.rime}-step-${idx}`}>
              <span
                title={isStepPending ? 'Chờ bổ sung âm thanh' : undefined}
                className={`
                  text-xs px-1.5 py-0.5 rounded-md font-semibold transition-all duration-150
                  ${
                    isStepActive
                      ? 'bg-amber-400 text-amber-950 font-bold scale-110 shadow-sm'
                      : isStepPending
                      ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                      : isLastBlended
                      ? 'text-emerald-900 font-bold'
                      : 'text-stone-600'
                  }
                `}
              >
                {part}
              </span>
              {idx < formulaParts.length - 1 && (
                <span className="text-[10px] text-stone-400 font-bold">›</span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
});
