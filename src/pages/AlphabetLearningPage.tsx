import React, { useState, useEffect } from 'react';
import { Volume2 } from 'lucide-react';
import {
  ALPHABET_LETTERS,
  COMPOUND_CONSONANTS,
  RIME_CATEGORIES,
  type RimeItem,
} from '../core/data/vietnameseAlphabet.ts';
import { LessonPlayer } from '../core/audio/LessonPlayer.ts';
import { PENDING_COMPONENT_KEYS } from '../core/audio/pendingKeys.ts';
import { LetterCard } from '../components/alphabet/LetterCard.tsx';
import { RimeCard } from '../components/alphabet/RimeCard.tsx';
import { SoundBlendingTray } from '../components/alphabet/SoundBlendingTray.tsx';

type AlphabetTab = 'letters' | 'compounds' | 'rimes' | 'blending';

export const AlphabetLearningPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AlphabetTab>('letters');

  // Trạng thái phát âm
  const [activeAudioKey, setActiveAudioKey] = useState<string | null>(null);
  const [activeRimeStepIndex, setActiveRimeStepIndex] = useState<number | null>(null);

  const [audioError, setAudioError] = useState(false);
  useEffect(() => () => LessonPlayer.stop(), []);

  const handleTabChange = (tab: AlphabetTab) => {
    LessonPlayer.stop();
    setActiveAudioKey(null);
    setActiveRimeStepIndex(null);
    setAudioError(false);
    setActiveTab(tab);
  };

  const handlePlay = (key: string) => {
    if (PENDING_COMPONENT_KEYS.has(key)) return;
    setAudioError(false);
    setActiveRimeStepIndex(null);
    setActiveAudioKey(key);
    LessonPlayer.playSample(key, 1, { component: true }, () => setActiveAudioKey(null), () => {
      setAudioError(true);
      setActiveAudioKey(null);
    });
  };

  const handlePlayRimeFormula = (rime: RimeItem) => {
    if (PENDING_COMPONENT_KEYS.has(rime.sampleKey)) return;
    setAudioError(false);
    setActiveAudioKey(rime.sampleKey);
    setActiveRimeStepIndex(0);
    LessonPlayer.playBlend(
      rime.spellingSteps,
      0.85,
      (step) => setActiveRimeStepIndex(step),
      () => {
        setActiveAudioKey(null);
        setActiveRimeStepIndex(null);
      },
      () => {
        setAudioError(true);
        setActiveAudioKey(null);
        setActiveRimeStepIndex(null);
      },
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-800 font-sans pb-16 select-none">
      {/* Container Chính */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4">
        {/* Banner Giới Thiệu & Điều Hướng Tab */}
        <div className="bg-white/80 backdrop-blur-md rounded-3xl p-4 sm:p-5 border-2 border-amber-200/80 shadow-[0_4px_0_#fde68a] mb-6">
          <div className="pb-3 border-b border-stone-100">
            <h1 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
              Bảng Chữ Cái Tiếng Việt
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 font-medium mt-0.5">
              Chuẩn ngữ âm SGK Lớp 1 (Bộ GD&ĐT) • Phát âm chuẩn theo Âm ("bờ", "cờ", "ca", "dờ"...)
            </p>
          </div>

          {/* Tab Điều Hướng Chuẩn Montessori */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mt-3">
            <button
              type="button"
              onClick={() => handleTabChange('letters')}
              className={`
                min-h-[48px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer shadow-sm
                ${
                  activeTab === 'letters'
                    ? 'bg-amber-500 text-white shadow-[0_4px_0_#b45309] -translate-y-0.5'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }
              `}
            >
              <span>Aa</span>
              <span>29 Chữ Cái</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('compounds')}
              className={`
                min-h-[48px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer shadow-sm
                ${
                  activeTab === 'compounds'
                    ? 'bg-amber-500 text-white shadow-[0_4px_0_#b45309] -translate-y-0.5'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }
              `}
            >
              <span>ch</span>
              <span>11 Âm Ghép</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('rimes')}
              className={`
                min-h-[48px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer shadow-sm
                ${
                  activeTab === 'rimes'
                    ? 'bg-emerald-600 text-white shadow-[0_4px_0_#047857] -translate-y-0.5'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }
              `}
            >
              <span>an</span>
              <span>Bảng Vần</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange('blending')}
              className={`
                min-h-[48px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer shadow-sm
                ${
                  activeTab === 'blending'
                    ? 'bg-sky-600 text-white shadow-[0_4px_0_#0369a1] -translate-y-0.5'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }
              `}
            >
              <span>b+a</span>
              <span>Khay Ghép Vần</span>
            </button>
          </div>
        </div>

        {audioError && <p role="status" className="mb-3 text-sm text-rose-700">Không mở được mẫu âm. Hãy thử lại.</p>}
        {/* TAB 1: 29 CHỮ CÁI (KHÔNG PHÂN CHIA NGUYÊN ÂM / PHỤ ÂM) */}
        {activeTab === 'letters' && (
          <div>
            <div className="mb-4">
              <span className="text-xs sm:text-sm text-stone-500 font-medium">
                Chạm vào chữ cái để nghe phát âm chuẩn theo SGK Lớp 1.
              </span>
            </div>

            {/* Grid 29 Thẻ Chữ Cái Thống Nhất */}
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-7 lg:grid-cols-8 gap-2.5 sm:gap-3">
              {ALPHABET_LETTERS.map((item) => (
                <LetterCard
                  key={item.letter}
                  letter={item}
                  isPlaying={activeAudioKey === item.sampleKey}
                  onClick={() => handlePlay(item.sampleKey)}
                />
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: 11 ÂM GHÉP (KHÔNG PHIÊN ÂM GẠCH CHÉO) */}
        {activeTab === 'compounds' && (
          <div>
            <div className="mb-4">
              <p className="text-xs sm:text-sm text-stone-500 font-medium">
                11 âm ghép cơ bản trong tiếng Việt. Chạm vào chữ để nghe phát âm.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
              {COMPOUND_CONSONANTS.map((comp) => {
                const isPlaying = activeAudioKey === comp.sampleKey;
                const isPending = PENDING_COMPONENT_KEYS.has(comp.sampleKey);
                return (
                  <button
                    key={comp.consonant}
                    type="button"
                    disabled={isPending}
                    onClick={() => handlePlay(comp.sampleKey)}
                    title={isPending ? 'Chờ bổ sung âm thanh' : undefined}
                    aria-label={`Âm ghép ${comp.consonant}${isPending ? ' (Chờ bổ sung âm thanh)' : ''}`}
                    className={`
                      relative group flex flex-col items-center justify-between p-4 rounded-3xl border-2 transition-all duration-150 select-none outline-none min-h-[110px]
                      focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2
                      ${
                        isPending
                          ? 'bg-stone-100/80 border-stone-200 text-stone-400 cursor-not-allowed opacity-75'
                          : isPlaying
                          ? 'cursor-pointer bg-amber-100 border-amber-500 shadow-[0_6px_0_#d97706] -translate-y-1 scale-105'
                          : 'cursor-pointer bg-[#FFFDF9] hover:bg-amber-50/70 border-[#F6EAD8] hover:border-amber-300 shadow-[0_4px_0_#F0DFCA] hover:shadow-[0_5px_0_#FCD34D] hover:-translate-y-0.5 active:translate-y-1 active:shadow-none'
                      }
                    `}
                  >
                    <div className="my-auto">
                      <span className={`text-4xl font-extrabold tracking-tight transition-colors ${
                        isPending ? 'text-stone-400' : isPlaying ? 'text-amber-950' : 'text-stone-800 group-hover:text-amber-950'
                      }`}>
                        {comp.consonant}
                      </span>
                    </div>

                    <div className="flex items-center justify-center h-4 mt-2">
                      {isPending ? (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                          Chờ bổ sung âm thanh
                        </span>
                      ) : isPlaying ? (
                        <Volume2 className="w-4 h-4 text-amber-600 animate-pulse" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-stone-300 group-hover:text-amber-500 transition-colors" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: BẢNG VẦN THEO 4 HỌ VẦN */}
        {activeTab === 'rimes' && (
          <div className="space-y-6">
            <div className="mb-2">
              <p className="text-xs sm:text-sm text-stone-500 font-medium">
                Chạm vào chữ vần để nghe đọc trơn, hoặc bấm nút Ghép để nghe đánh vần từng bước.
              </p>
            </div>

            {RIME_CATEGORIES.map((category) => (
              <section key={category.id} className="space-y-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-emerald-950">
                    {category.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-500">
                    {category.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                  {category.rimes.map((rimeItem) => {
                    const isRimePlaying = activeAudioKey === rimeItem.sampleKey;
                    return (
                      <RimeCard
                        key={rimeItem.sampleKey}
                        rime={rimeItem}
                        isPlaying={isRimePlaying}
                        activeStepIndex={isRimePlaying ? activeRimeStepIndex : null}
                        onPlayRime={() => handlePlay(rimeItem.sampleKey)}
                        onPlayFormula={() => handlePlayRimeFormula(rimeItem)}
                      />
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* TAB 4: KHAY GHÉP VẦN TƯƠNG TÁC */}
        {activeTab === 'blending' && <SoundBlendingTray />}
      </div>
    </div>
  );
};
