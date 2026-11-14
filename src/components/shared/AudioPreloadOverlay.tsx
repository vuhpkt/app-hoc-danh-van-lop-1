/// <reference types="vite-plugin-pwa/client" />
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DownloadCloud,
  RefreshCw,
  Share,
  Smartphone,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';
import {
  AudioBundleError,
  AudioBundleLoader,
  formatByteProgress,
  formatBytesMiB,
  type AudioBundleProgress,
} from '../../core/audio/AudioBundleLoader';
import { PACKS, TOTAL_PACK_BYTES } from '../../core/audio/generatedPackManifest';
import { loadAudioIndex } from '../../core/audio/AudioLibrary';
import { webAudioEngine } from '../../core/audio/WebAudioEngine';

export interface AudioPreloadOverlayProps {
  onReady: () => void;
}

type OverlayStatus = 'checking' | 'downloading' | 'completed_wait_tap' | 'error';

let swRegistrationPromise: Promise<void> | null = null;

function ensureServiceWorkerRegistered(): Promise<void> {
  if (!import.meta.env.PROD) {
    return Promise.resolve();
  }
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve();
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = new Promise<void>((resolve, reject) => {
      registerSW({
        immediate: true,
        onRegisteredSW() {
          resolve();
        },
        onRegisterError(error) {
          swRegistrationPromise = null;
          reject(error);
        },
      });
    });
  }
  return swRegistrationPromise;
}

function getErrorGuidance(err: unknown): { title: string; detail: string; tip: string } {
  if (err instanceof AudioBundleError) {
    switch (err.code) {
      case 'BLOCKED':
        return {
          title: 'Kho âm thanh đang bị khóa bởi tab khác',
          detail: err.message,
          tip: 'Vui lòng đóng các tab hoặc cửa sổ khác đang mở ứng dụng này rồi bấm "Thử lại".',
        };
      case 'QUOTA_EXCEEDED':
        return {
          title: 'Bộ nhớ thiết bị không đủ chỗ trống',
          detail: err.message,
          tip: `Ứng dụng cần khoảng ${formatBytesMiB(TOTAL_PACK_BYTES)} dung lượng trống để lưu 12.086 âm tiết offline. Hãy giải phóng thêm bộ nhớ hoặc thoát chế độ ẩn danh rồi thử lại.`,
        };
      case 'HTML_FALLBACK_RESPONSE':
        return {
          title: 'Không tìm thấy tệp gói âm thanh trên máy chủ',
          detail: err.message,
          tip: 'Máy chủ trả về trang HTML thay vì gói âm thanh nhị phân. Hãy kiểm tra đường dẫn triển khai hoặc kết nối mạng.',
        };
      case 'SIZE_MISMATCH':
      case 'CHECKSUM_MISMATCH':
        return {
          title: 'Gói âm thanh tải về chưa toàn vẹn',
          detail: err.message,
          tip: 'Các gói đã hợp lệ vẫn được giữ nguyên. Bấm "Thử lại" để tải tiếp phần còn thiếu.',
        };
      case 'SERVICE_WORKER_ERROR':
        return {
          title: 'Chế độ Offline App Shell chưa sẵn sàng',
          detail: err.message,
          tip: 'Ứng dụng cần kích hoạt Service Worker để chạy khi mất mạng. Hãy tải lại trang hoặc kiểm tra quyền bộ nhớ trình duyệt.',
        };
      default:
        return {
          title: 'Chưa thể hoàn tất tải kho âm thanh offline',
          detail: err.message,
          tip: 'Vui lòng kiểm tra kết nối Wi-Fi / 4G rồi bấm "Thử lại" — các gói đã tải xong sẽ được giữ lại.',
        };
    }
  }

  return {
    title: 'Đã xảy ra lỗi khi chuẩn bị âm thanh',
    detail: err instanceof Error ? err.message : 'Lỗi không xác định.',
    tip: 'Hãy bấm "Thử lại" để tiếp tục.',
  };
}

function unlockAudioContextForSafari(): void {
  try {
    const ctx = webAudioEngine.getAudioContext();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const silentBuffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = silentBuffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Non-fatal if browser restricts audio in headless/unsupported environment
  }
}

export function AudioPreloadOverlay({ onReady }: AudioPreloadOverlayProps) {
  const [status, setStatus] = useState<OverlayStatus>('checking');
  const [progress, setProgress] = useState<AudioBundleProgress>({
    phase: 'checking',
    loadedBytes: 0,
    totalBytes: TOTAL_PACK_BYTES,
    percent: 0,
    formattedProgress: formatByteProgress(0, TOTAL_PACK_BYTES),
    completedPacks: 0,
    totalPacks: PACKS.length,
    skippedPacks: 0,
    swReady: false,
    fastPath: false,
  });
  const [errorInfo, setErrorInfo] = useState<{ title: string; detail: string; tip: string } | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const createLoader = useCallback(() => {
    const swSupported =
      import.meta.env.PROD && typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

    return new AudioBundleLoader({
      verifyIndex: loadAudioIndex,
      requireServiceWorker: swSupported,
      registerServiceWorker: swSupported ? ensureServiceWorkerRegistered : undefined,
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    const run = async () => {
      setErrorInfo(null);
      const loader = createLoader();

      // Fast-path (<500ms) on subsequent visits when all 28 packs & SW are already ready
      if (retryToken === 0) {
        const fastReady = await loader.checkFastReady();
        if (cancelled) return;
        if (fastReady) {
          onReadyRef.current();
          return;
        }
      }

      setStatus('downloading');
      try {
        const result = await loader.ensureReady({
          signal: controller.signal,
          onProgress: (nextProgress) => {
            if (!cancelled) {
              setProgress(nextProgress);
            }
          },
        });

        if (cancelled) return;

        if (result.fastPath) {
          onReadyRef.current();
          return;
        }

        setStatus('completed_wait_tap');
      } catch (err) {
        if (cancelled) return;
        if (err instanceof AudioBundleError && err.code === 'ABORTED') {
          return;
        }
        swRegistrationPromise = null;
        setErrorInfo(getErrorGuidance(err));
        setStatus('error');
      }
    };

    run();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [createLoader, retryToken]);

  const handleRetry = () => {
    swRegistrationPromise = null;
    setRetryToken((prev) => prev + 1);
  };

  const handleStartLearning = () => {
    unlockAudioContextForSafari();
    onReadyRef.current();
  };

  const phaseLabel =
    progress.phase === 'checking'
      ? 'Đang kiểm tra kho âm thanh trên máy...'
      : progress.phase === 'waiting_sw'
          ? 'Đang hoàn tất Offline App Shell (Service Worker)...'
          : progress.phase === 'ready'
            ? 'Kho 12.086 âm tiết & Offline Shell đã sẵn sàng!'
            : `Đang tải kho âm tiết (${progress.completedPacks}/${progress.totalPacks} gói)...`;

  if (status === 'checking') {
    return (
      <div
        className="fixed inset-0 z-50 bg-[#F8F6F1] flex items-center justify-center p-4"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-3 bg-white px-5 py-3.5 rounded-2xl shadow-sm border border-amber-200/80 text-sm font-bold text-stone-700">
          <DownloadCloud className="w-5 h-5 text-amber-500 animate-pulse" />
          <span>Đang kiểm tra kho âm thanh offline...</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#F8F6F1]/95 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audio-preload-title"
    >
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-xl border border-amber-200/80 p-6 sm:p-8 space-y-5">
        {/* Header */}
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
            {status === 'error' ? (
              <AlertTriangle className="w-6 h-6 text-rose-600" />
            ) : status === 'completed_wait_tap' ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            ) : (
              <DownloadCloud className="w-6 h-6 text-amber-600 animate-pulse" />
            )}
          </div>
          <div className="space-y-1">
            <h1 id="audio-preload-title" className="text-lg sm:text-xl font-black text-stone-900">
              Chuẩn bị giọng đọc chuẩn Hà Nội
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
              Tải trọn bộ <strong className="text-stone-800">12.086 âm tiết</strong> ({formatBytesMiB(TOTAL_PACK_BYTES)}) một lần duy nhất để bé học đánh vần mượt mà ngay cả khi mất mạng.
            </p>
          </div>
        </div>

        {/* Progress Panel */}
        <div className="bg-stone-50 rounded-2xl p-4 border border-stone-200/80 space-y-3">
          <div className="flex items-center justify-between text-xs sm:text-sm font-bold text-stone-700">
            <span>{phaseLabel}</span>
            <span className="tabular-nums text-amber-700 font-black">
              {progress.percent.toFixed(1)}%
            </span>
          </div>

          <div
            className="w-full h-3.5 bg-stone-200 rounded-full overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress.percent)}
          >
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                status === 'error'
                  ? 'bg-rose-500'
                  : status === 'completed_wait_tap'
                    ? 'bg-emerald-500'
                    : 'bg-gradient-to-r from-amber-400 to-orange-500'
              }`}
              style={{ width: `${Math.max(2, Math.min(100, progress.percent))}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
            <span className="font-bold tabular-nums">{progress.formattedProgress}</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span
                className={`w-2 h-2 rounded-full ${
                  progress.swReady ? 'bg-emerald-500' : 'bg-amber-400 animate-pulse'
                }`}
              />
              {progress.swReady ? 'Offline Shell sẵn sàng' : 'Đang kích hoạt Offline Shell'}
            </span>
          </div>
        </div>

        {/* Error Box */}
        {status === 'error' && errorInfo && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-2 text-left">
            <div className="text-sm font-extrabold text-rose-900">{errorInfo.title}</div>
            <p className="text-xs text-rose-700 break-words">{errorInfo.detail}</p>
            <p className="text-xs text-rose-800 font-semibold">{errorInfo.tip}</p>
          </div>
        )}

        {/* Action Button */}
        {status === 'error' && (
          <button
            type="button"
            onClick={handleRetry}
            className="w-full py-3.5 px-5 rounded-2xl bg-amber-500 hover:bg-amber-600 active:scale-[0.99] text-white font-black text-sm sm:text-base shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Thử lại (giữ nguyên các gói đã tải)</span>
          </button>
        )}

        {status === 'completed_wait_tap' && (
          <button
            type="button"
            onClick={handleStartLearning}
            className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-black text-base shadow-lg flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Volume2 className="w-5 h-5" />
            <span>Bắt đầu học</span>
            <Sparkles className="w-4 h-4" />
          </button>
        )}

        {/* iOS Safari PWA Tip */}
        <div className="bg-amber-50/80 border border-amber-200/70 rounded-2xl p-3.5 flex items-start gap-3 text-xs text-stone-700 leading-relaxed">
          <Smartphone className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-extrabold text-stone-900">Trên iPhone hoặc iPad, </span>
            Bấm nút Chia sẻ{' '}
            <Share className="inline w-3.5 h-3.5 text-sky-600 mx-0.5 -mt-0.5" aria-hidden="true" />{' '}
            rồi chọn <strong>&ldquo;Thêm vào MH chính&rdquo;</strong> để dễ mở ứng dụng khi học ngoại tuyến.
          </div>
        </div>
      </div>
    </div>
  );
}
