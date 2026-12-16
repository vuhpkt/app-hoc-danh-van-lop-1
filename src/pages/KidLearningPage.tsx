import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { PlusCircle, AlertCircle, BookOpen, PenLine } from 'lucide-react';
import { Token, ReadingMode } from '../types/index.ts';
import { tokenizeVietnameseText } from '../core/parser/vietnamesePhonics.ts';
import { getToneGlyphForStep } from '../core/parser/toneDisplay.ts';
import { LessonPlayer } from '../core/audio/LessonPlayer.ts';
import { loadAudioIndex, resolveLearningSample } from '../core/audio/AudioLibrary.ts';
import { audioManager } from '../core/audio/AudioManager.ts';
import { GRADE1_LESSONS } from '../core/data/grade1Lessons.ts';
import { KidReaderBoard } from '../components/kid/KidReaderBoard.tsx';
import { KidControlBar } from '../components/shared/KidControlBar.tsx';
import { PhonicsBadgeModal } from '../components/kid/PhonicsBadgeModal.tsx';
import { PhonicsKaraokeStage } from '../components/kid/PhonicsKaraokeStage.tsx';
import { ParentLessonModal } from '../components/parent/ParentLessonModal.tsx';
import { readActiveLesson, saveActiveLesson, type CustomLessonData } from '../core/data/lessonStorage.ts';

export { GRADE1_LESSONS };

export const KidLearningPage: React.FC = () => {
  const [currentLesson, setCurrentLesson] = useState<CustomLessonData>(() => readActiveLesson() ?? GRADE1_LESSONS[0]);

  const tokens = useMemo(() => tokenizeVietnameseText(currentLesson.text), [currentLesson.text]);
  const [activeWordIdx, setActiveWordIdx] = useState<number>(-1);
  const [resumeWordIdx, setResumeWordIdx] = useState<number>(0);
  const [activeSubStepIndex, setActiveSubStepIndex] = useState<number>(-1);
  const [activeSubStepLabel, setActiveSubStepLabel] = useState<string>('');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [readingMode, setReadingMode] = useState<ReadingMode>('fluent');
  const [speed, setSpeed] = useState<number>(1.0);
  const [selectedToken, setSelectedToken] = useState<Token | null>(null);
  const [showParentModal, setShowParentModal] = useState<boolean>(false);
  const [missingCount, setMissingCount] = useState(0);
  const [audioError, setAudioError] = useState(false);

  const handleStop = useCallback(() => {
    LessonPlayer.stop();
    setIsPlaying(false);
    setActiveSubStepIndex(-1);
    setActiveSubStepLabel('');
  }, []);

  const handleResetToStart = useCallback(() => {
    handleStop();
    setActiveWordIdx(-1);
    setResumeWordIdx(0);
    setSelectedToken(null);
  }, [handleStop]);

  useEffect(() => () => LessonPlayer.stop(), []);

  useEffect(() => {
    let cancelled = false;
    loadAudioIndex().then(index => {
      if (cancelled) return;
      const words = new Set(tokens.filter(token => token.type === 'syllable').map(token => token.text.toLowerCase()));
      setMissingCount([...words].filter(word => !resolveLearningSample(index, word)).length);
    }).catch(() => {
      if (!cancelled) setAudioError(true);
    });
    return () => { cancelled = true; };
  }, [tokens]);

  const syllablesOnly = useMemo(() => tokens.filter((t) => t.type === 'syllable'), [tokens]);

  const currentStageToken = useMemo(() => {
    if (activeWordIdx >= 0 && activeWordIdx < syllablesOnly.length) {
      return syllablesOnly[activeWordIdx];
    }
    if (selectedToken) {
      return selectedToken;
    }
    return syllablesOnly[0] || null;
  }, [activeWordIdx, selectedToken, syllablesOnly]);

  const handleSelectLesson = (lesson: CustomLessonData) => {
    handleResetToStart();
    setAudioError(false);
    setCurrentLesson(lesson);
    saveActiveLesson(lesson);
  };

  const reportAudioError = () => setAudioError(true);

  const showStep = (index: number, label: string) => {
    setActiveSubStepIndex(index);
    setActiveSubStepLabel(label);
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      handleStop();
      return;
    }
    handleStop();
    setAudioError(false);
    setSelectedToken(null);
    setIsPlaying(true);
    audioManager.playClickSound();
    const spelling = readingMode !== 'fluent';
    const startIdx = resumeWordIdx >= 0 && resumeWordIdx < syllablesOnly.length ? resumeWordIdx : 0;
    LessonPlayer.playLesson(LessonPlayer.packageTokensForPlayback(tokens), spelling, speed,
      (word, step, label) => {
        setActiveWordIdx(word);
        setResumeWordIdx(word);
        if (spelling) showStep(step, label);
      },
      () => {
        handleResetToStart();
        audioManager.playSuccessChime();
      },
      reportAudioError,
      startIdx,
    );
  };

  const updateTokenPosition = (token: Token) => {
    const syllableIndex = syllablesOnly.findIndex(item => item.id === token.id);
    if (syllableIndex !== -1) {
      setActiveWordIdx(syllableIndex);
      setResumeWordIdx(LessonPlayer.resolveNextResumeIndex(syllableIndex, syllablesOnly.length));
    }
  };

  const handleTokenClick = (token: Token) => {
    handleStop();
    updateTokenPosition(token);
    if (!token.phonics) return;
    if (readingMode === 'fluent') {
      setSelectedToken(null);
      LessonPlayer.playSample(token.text, speed, undefined, undefined, reportAudioError);
    } else {
      setSelectedToken(token);
      playSingleWord(token);
    }
  };

  const handleTokenDoubleClick = (token: Token) => {
    if (readingMode !== 'fluent' || !token.phonics) return;
    handleStop();
    updateTokenPosition(token);
    setSelectedToken(token);
  };

  const playSingleWord = (token: Token) => {
    setIsPlaying(true);
    LessonPlayer.playLesson([{ text: token.text, breakdown: token.phonics }], true, speed,
      (_word, step, label) => showStep(step, label),
      () => {
        setIsPlaying(false);
        showStep(-1, '');
      },
      reportAudioError,
    );
  };

  // Đổi tốc độ trực tiếp (live speed) ngay cả khi đang phát bài mà không ngắt quãng
  const handleSpeedChange = useCallback((newSpeed: number) => {
    setSpeed(newSpeed);
    LessonPlayer.setSpeed(newSpeed);
  }, []);

  const handleStageStepClick = (stepIndex: number, stepLabel: string) => {
    handleStop();
    showStep(stepIndex, stepLabel);
    const done = () => showStep(-1, '');
    if (currentStageToken?.phonics) {
      LessonPlayer.playSingleStep(currentStageToken.phonics, stepIndex, speed, done, reportAudioError);
    } else {
      LessonPlayer.playSample(stepLabel, speed, undefined, done, reportAudioError);
    }
  };

  const handleStageReplayWord = () => {
    if (!currentStageToken?.phonics) return;
    handleStop();
    const index = syllablesOnly.findIndex(item => item.id === currentStageToken.id);
    if (index !== -1) {
      setActiveWordIdx(index);
      setResumeWordIdx(LessonPlayer.resolveNextResumeIndex(index, syllablesOnly.length));
    }
    playSingleWord(currentStageToken);
  };


  const activeSubStepTone = activeSubStepIndex >= 0
    ? getToneGlyphForStep(currentStageToken?.phonics, activeSubStepIndex, activeSubStepLabel)
    : null;

  return (
    <div className="min-h-screen bg-[#F8F6F1] p-3 sm:p-6 md:p-8 space-y-4 sm:space-y-5 max-w-4xl mx-auto transition-colors">
      {/* HEADER BÉ HỌC: THANH LỊCH & TỐI GIẢN */}
      <header className="flex items-center justify-between gap-3 pb-1">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-amber-400 text-stone-950 flex items-center justify-center font-black shadow-2xs">
            <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-stone-900 tracking-tight">
              Bé Tập Đọc & Đánh Vần
            </h1>
            <p className="text-[11px] sm:text-xs text-stone-500 font-bold">
              SGK Tiếng Việt 1 • Kết Nối Tri Thức
            </p>
          </div>
        </div>

        {/* GÓC PHỤ HUYNH TINH GỌN */}
        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setShowParentModal(true)}
            className="flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-black text-xs shadow-2xs transition-all cursor-pointer active:scale-95"
            title="Nhập hoặc dán văn bản để nạp bài học mới"
          >
            <PlusCircle className="w-4 h-4" />
            <span className="hidden sm:inline">Nạp Bài Mới</span>
          </button>

        </div>
      </header>

      {/* MODAL NẠP BÀI */}
      <ParentLessonModal
        isOpen={showParentModal}
        onClose={() => setShowParentModal(false)}
        onSaveLesson={handleSelectLesson}
      />

      {/* THANH CHỌN BÀI ĐỌC DẠNG PILL CAROUSEL GỌN GÀNG */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none py-1">
        {!GRADE1_LESSONS.some((l) => l.id === currentLesson.id) && (
          <button
            type="button"
            onClick={() => handleSelectLesson(currentLesson)}
            className="px-3.5 py-1.5 rounded-full text-xs font-black border-2 border-amber-500 bg-amber-500 text-white shadow-2xs whitespace-nowrap cursor-pointer flex items-center gap-1.5"
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>{currentLesson.title}</span>
          </button>
        )}

        {GRADE1_LESSONS.map((lesson) => {
          const isSelected = currentLesson.id === lesson.id;
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => handleSelectLesson(lesson)}
              className={`px-3.5 py-1.5 rounded-full text-xs transition-all cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'bg-amber-400 text-stone-950 border-2 border-amber-500 font-black shadow-2xs scale-105'
                  : 'bg-white text-stone-600 border border-stone-200/80 font-bold hover:border-amber-300 hover:bg-amber-50/50'
              }`}
            >
              {lesson.title}
            </button>
          );
        })}
      </div>

      {(missingCount > 0 || audioError) && (
        <div role="status" className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-stone-800">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          {audioError
            ? 'Không mở được một phần kho âm. Kết nối mạng rồi tải lại trang nếu lỗi tiếp diễn.'
            : `Kho âm chưa có mẫu đọc cho ${missingCount} tiếng trong bài này.`}
        </div>
      )}

      {/* SÂN KHẤU ĐÁNH VẦN KARAOKE (OPTION 1: PHÍA TRÊN BÀI ĐỌC) */}
      {readingMode === 'spelling' && (
        <PhonicsKaraokeStage
          token={currentStageToken}
          activeStepIndex={activeSubStepIndex}
          activeStepLabel={activeSubStepLabel}
          isPlaying={isPlaying}
          onStepClick={handleStageStepClick}
          onReplayWord={handleStageReplayWord}
        />
      )}

      {/* BẢNG BÀI ĐỌC (TRANG SÁCH GIẤY NGÀ ẤM ÁP) */}
      <KidReaderBoard
        tokens={tokens}
        title={currentLesson.title}
        activeWordIndex={activeWordIdx}
        activeSubStepLabel={activeSubStepLabel}
        activeSubStepTone={activeSubStepTone}
        readingMode={readingMode}
        onTokenClick={handleTokenClick}
        onTokenDoubleClick={handleTokenDoubleClick}
      />

      {/* BẢNG ĐIỀU KHIỂN NỔI SIÊU GỌN (FLOATING CONTROL DOCK) */}
      <KidControlBar
        isPlaying={isPlaying}
        readingMode={readingMode}
        speed={speed}
        onTogglePlay={handleTogglePlay}
        onReset={handleResetToStart}
        onModeChange={(m) => {
          handleStop();
          setSelectedToken(null);
          setReadingMode(m);
        }}
        onSpeedChange={handleSpeedChange}
      />

      {/* POPUP BÓC TÁCH NGỮ ÂM KHI CHẠM VÀO TỪ TRONG CHẾ ĐỘ ĐỌC TRƠN */}
      {readingMode === 'fluent' && selectedToken && (
        <PhonicsBadgeModal
          key={selectedToken.id}
          token={selectedToken}
          speed={speed}
          onClose={() => {
            handleStop();
            setSelectedToken(null);
          }}
        />
      )}
    </div>
  );
};
