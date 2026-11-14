import { audioCacheService, AudioCacheError } from './AudioCacheService.ts';
import type { CachedAudioPackRecord, SaveAudioPackInput } from './AudioCacheService.ts';
import {
  INDEX_HASH,
  PACKS,
  PACK_VERSION,
  TOTAL_PACK_BYTES,
  type PackManifestEntry,
} from './generatedPackManifest.ts';

export const BYTES_PER_MIB = 1024 * 1024;
const DEFAULT_CONCURRENCY = 3;
const MAX_CONCURRENCY = 4;
const DEFAULT_SW_TIMEOUT_MS = 20_000;
const FAST_READY_STORAGE_PREFIX = 'vietphonics_bundle_ready';

function readinessKey(version: string, indexHash: string): string {
  return `${FAST_READY_STORAGE_PREFIX}:${version}:${indexHash}`;
}

export function invalidateAudioReady(version: string, indexHash: string): void {
  try {
    getDefaultStorage()?.removeItem(readinessKey(version, indexHash));
  } catch { /* A blocked readiness marker cannot be used for fast startup. */ }
}

export type AudioBundleErrorCode =
  | 'HTML_FALLBACK_RESPONSE'
  | 'HTTP_ERROR'
  | 'NETWORK_ERROR'
  | 'SIZE_MISMATCH'
  | 'CHECKSUM_MISMATCH'
  | 'SERVICE_WORKER_ERROR'
  | 'QUOTA_EXCEEDED'
  | 'BLOCKED'
  | 'INDEXEDDB_UNAVAILABLE'
  | 'CRYPTO_UNAVAILABLE'
  | 'ABORTED';

export class AudioBundleError extends Error {
  public readonly code: AudioBundleErrorCode;
  public readonly packId?: string;
  public readonly cause?: unknown;

  constructor(
    code: AudioBundleErrorCode,
    message: string,
    options: { packId?: string; cause?: unknown } = {},
  ) {
    super(message);
    this.name = 'AudioBundleError';
    this.code = code;
    this.packId = options.packId;
    this.cause = options.cause;
  }
}

export interface PackCacheAdapter {
  init(): Promise<void>;
  getInstalledPackIds(version: string): Promise<string[]>;
  getPackRecord(version: string, packId: string): Promise<CachedAudioPackRecord | null>;
  savePack(input: SaveAudioPackInput): Promise<void>;
}

export interface ServiceWorkerWorkerLike {
  state?: string;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface ServiceWorkerRegistrationLike {
  active?: ServiceWorkerWorkerLike | null;
  installing?: ServiceWorkerWorkerLike | null;
  waiting?: ServiceWorkerWorkerLike | null;
}

export interface ServiceWorkerContainerLike {
  controller?: unknown | null;
  ready: Promise<ServiceWorkerRegistrationLike>;
  getRegistration?: (clientURL?: string) => Promise<ServiceWorkerRegistrationLike | undefined>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AudioBundleProgress {
  phase: 'checking' | 'downloading' | 'waiting_sw' | 'ready' | 'error';
  loadedBytes: number;
  totalBytes: number;
  percent: number;
  formattedProgress: string;
  completedPacks: number;
  totalPacks: number;
  skippedPacks: number;
  swReady: boolean;
  fastPath: boolean;
  currentPackId?: string;
}

export interface AudioBundleResult {
  ready: boolean;
  fastPath: boolean;
  swReady: boolean;
  loadedBytes: number;
  totalBytes: number;
  formattedTotal: string;
  completedPacks: number;
  totalPacks: number;
  downloadedPacks: number;
  skippedPacks: number;
}

export interface AudioBundleLoaderDeps {
  cache?: PackCacheAdapter;
  fetchFn?: typeof fetch;
  cryptoSubtle?: SubtleCrypto;
  baseUrl?: string;
  packs?: readonly PackManifestEntry[];
  packVersion?: string;
  indexHash?: string;
  totalBytes?: number;
  concurrency?: number;
  serviceWorker?: ServiceWorkerContainerLike | null;
  requireServiceWorker?: boolean;
  registerServiceWorker?: () => Promise<void>;
  swTimeoutMs?: number;
  storage?: StorageLike | null;
  verifyIndex?: () => Promise<unknown>;
}

export interface EnsureReadyOptions {
  onProgress?: (progress: AudioBundleProgress) => void;
  signal?: AbortSignal;
  verifyIntegrity?: boolean;
}

/**
 * Định dạng dung lượng sang đơn vị MiB (1024 * 1024 bytes), ví dụ: `73.05 MiB`.
 */
export function formatBytesMiB(bytes: number): string {
  const safeBytes = Number.isFinite(bytes) ? Math.max(0, bytes) : 0;
  return `${(safeBytes / BYTES_PER_MIB).toFixed(2)} MiB`;
}

/**
 * Định dạng tiến trình tải theo cùng một đơn vị MiB, luôn kẹp `loadedBytes` trong `[0, totalBytes]`.
 */
export function formatByteProgress(
  loadedBytes: number,
  totalBytes: number = TOTAL_PACK_BYTES,
): string {
  const safeTotal = Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : TOTAL_PACK_BYTES;
  const clampedLoaded = Math.min(safeTotal, Math.max(0, Number.isFinite(loadedBytes) ? loadedBytes : 0));
  return `${(clampedLoaded / BYTES_PER_MIB).toFixed(2)} / ${(safeTotal / BYTES_PER_MIB).toFixed(2)} MiB`;
}

/**
 * Chuẩn hóa URL tài nguyên với `import.meta.env.BASE_URL` (`./`, `/`, `/app-hoc-danh-van-lop-1/`).
 */
export function resolveAssetUrl(relativePath: string, baseUrl?: string): string {
  const rawBase =
    baseUrl ??
    ((typeof import.meta !== 'undefined' &&
      (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
      './');
  const cleanRel = relativePath.replace(/^(\.\/|\/)+/, '');
  const trimmedBase = rawBase.trim();

  if (!trimmedBase || trimmedBase === '.' || trimmedBase === './') {
    return `./${cleanRel}`;
  }

  const normalizedBase = trimmedBase.endsWith('/') ? trimmedBase : `${trimmedBase}/`;
  return `${normalizedBase}${cleanRel}`;
}

function getDefaultBaseUrl(): string {
  if (typeof import.meta !== 'undefined') {
    const envBase = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL;
    if (typeof envBase === 'string' && envBase.length > 0) {
      return envBase;
    }
  }
  return './';
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return null;
}

function getDefaultServiceWorker(): ServiceWorkerContainerLike | null {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker) {
    return navigator.serviceWorker as unknown as ServiceWorkerContainerLike;
  }
  return null;
}

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function looksLikeHtmlPrefix(buffer: ArrayBuffer): boolean {
  const slice = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 64));
  let text = '';
  for (let i = 0; i < slice.length; i += 1) {
    text += String.fromCharCode(slice[i]);
  }
  const normalized = text.trimStart().toLowerCase();
  return normalized.startsWith('<!doctype html') || normalized.startsWith('<html');
}

function mapCacheError(err: unknown, packId?: string): AudioBundleError {
  if (err instanceof AudioBundleError) return err;
  if (err instanceof AudioCacheError) {
    switch (err.code) {
      case 'QUOTA_EXCEEDED':
        return new AudioBundleError('QUOTA_EXCEEDED', err.message, { packId, cause: err });
      case 'BLOCKED':
        return new AudioBundleError('BLOCKED', err.message, { packId, cause: err });
      case 'INDEXEDDB_UNAVAILABLE':
      case 'OPEN_FAILED':
      case 'TRANSACTION_ABORTED':
      case 'TRANSACTION_ERROR':
      case 'INVALID_ARGUMENT':
      default:
        return new AudioBundleError('INDEXEDDB_UNAVAILABLE', err.message, { packId, cause: err });
    }
  }
  if (err && typeof err === 'object') {
    const rec = err as { name?: unknown; code?: unknown; message?: unknown };
    if (
      rec.name === 'QuotaExceededError' ||
      rec.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      rec.code === 22 ||
      rec.code === 1014
    ) {
      return new AudioBundleError(
        'QUOTA_EXCEEDED',
        'Thiết bị không đủ dung lượng lưu trữ offline (QuotaExceededError).',
        { packId, cause: err },
      );
    }
  }
  const msg = err instanceof Error ? err.message : 'Lỗi IndexedDB không xác định.';
  return new AudioBundleError('INDEXEDDB_UNAVAILABLE', msg, { packId, cause: err });
}

export class AudioBundleLoader {
  private readonly cache: PackCacheAdapter;
  private readonly fetchFn: typeof fetch;
  private readonly cryptoSubtle: SubtleCrypto | undefined;
  private readonly baseUrl: string;
  private readonly packs: readonly PackManifestEntry[];
  private readonly packVersion: string;
  private readonly indexHash: string;
  private readonly totalBytes: number;
  private readonly concurrency: number;
  private readonly serviceWorker: ServiceWorkerContainerLike | null;
  private readonly requireServiceWorker: boolean;
  private readonly registerServiceWorker?: () => Promise<void>;
  private readonly swTimeoutMs: number;
  private readonly storage: StorageLike | null;
  private readonly verifyIndex?: () => Promise<unknown>;

  constructor(deps: AudioBundleLoaderDeps = {}) {
    this.cache = deps.cache ?? audioCacheService;
    this.fetchFn = deps.fetchFn ?? globalThis.fetch.bind(globalThis);
    this.cryptoSubtle = deps.cryptoSubtle ?? globalThis.crypto?.subtle;
    this.baseUrl = deps.baseUrl ?? getDefaultBaseUrl();
    this.packs = deps.packs ?? PACKS;
    this.packVersion = deps.packVersion ?? PACK_VERSION;
    this.indexHash = deps.indexHash ?? INDEX_HASH;

    const computedSum = this.packs.reduce((acc, p) => acc + p.size, 0);
    this.totalBytes =
      deps.totalBytes ?? (this.packs === PACKS ? TOTAL_PACK_BYTES : computedSum);

    const requestedConcurrency = deps.concurrency ?? DEFAULT_CONCURRENCY;
    this.concurrency = Math.min(MAX_CONCURRENCY, Math.max(1, Math.floor(requestedConcurrency)));

    this.serviceWorker =
      deps.serviceWorker === undefined ? getDefaultServiceWorker() : deps.serviceWorker;
    this.requireServiceWorker = deps.requireServiceWorker ?? Boolean(this.serviceWorker);
    this.registerServiceWorker = deps.registerServiceWorker;
    this.swTimeoutMs = deps.swTimeoutMs ?? DEFAULT_SW_TIMEOUT_MS;
    this.storage = deps.storage === undefined ? getDefaultStorage() : deps.storage;
    this.verifyIndex = deps.verifyIndex;
  }

  private get fastMarkerKey(): string {
    return readinessKey(this.packVersion, this.indexHash);
  }

  private hasFastMarker(): boolean {
    if (!this.storage) return false;
    try {
      return this.storage.getItem(this.fastMarkerKey) === '1';
    } catch {
      return false;
    }
  }

  private setFastMarker(ready: boolean): void {
    if (!this.storage) return;
    try {
      if (ready) {
        this.storage.setItem(this.fastMarkerKey, '1');
      } else {
        this.storage.removeItem(this.fastMarkerKey);
      }
    } catch {
      // Ignore storage quota/security errors on optional marker
    }
  }

  /**
   * Kiểm tra nhanh (< 500ms) xem toàn bộ packs đã sẵn sàng và Service Worker đã kích hoạt chưa.
   */
  public async checkFastReady(): Promise<boolean> {
    if (!this.hasFastMarker()) return false;

    try {
      await this.cache.init();
      const installedIds = await this.cache.getInstalledPackIds(this.packVersion);
      const installedSet = new Set(installedIds);
      const allPacksPresent = this.packs.every((p) => installedSet.has(p.id));
      if (!allPacksPresent) return false;

      await this.verifyIndex?.();
      if (this.requireServiceWorker && this.serviceWorker) {
        if (typeof this.serviceWorker.getRegistration === 'function') {
          const reg = await this.serviceWorker.getRegistration();
          if (!reg) return false;
          // Nếu đang có bản cập nhật installing/waiting thì không fast-pass bằng SW cũ
          if (reg.installing || reg.waiting) return false;
          return Boolean(reg.active);
        }
        return Boolean(this.serviceWorker.controller);
      }

      return true;
    } catch {
      return false;
    }
  }

  private async waitForServiceWorkerReady(signal?: AbortSignal): Promise<boolean> {
    if (signal?.aborted) {
      throw new AudioBundleError('ABORTED', 'Đã hủy kiểm tra Service Worker.');
    }

    if (!this.requireServiceWorker || !this.serviceWorker) {
      return false;
    }

    return new Promise<boolean>((resolve, reject) => {
      let settled = false;
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      let trackedWorker: ServiceWorkerWorkerLike | null = null;
      let trackedListener: (() => void) | null = null;

      const cleanup = () => {
        if (timeoutId !== undefined) clearTimeout(timeoutId);
        if (signal) signal.removeEventListener('abort', onAbort);
        if (trackedWorker?.removeEventListener && trackedListener) {
          trackedWorker.removeEventListener('statechange', trackedListener);
        }
        trackedWorker = null;
        trackedListener = null;
      };

      const fail = (err: AudioBundleError) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const succeed = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(true);
      };

      const onAbort = () => {
        fail(new AudioBundleError('ABORTED', 'Đã hủy chờ Service Worker.'));
      };

      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true });
      }

      timeoutId = setTimeout(() => {
        fail(
          new AudioBundleError(
            'SERVICE_WORKER_ERROR',
            'Service Worker chưa sẵn sàng kịp thời để chạy ngoại tuyến.',
          ),
        );
      }, this.swTimeoutMs);

      const watchPendingWorker = (worker: ServiceWorkerWorkerLike): boolean => {
        if (worker.state === 'redundant') {
          fail(
            new AudioBundleError(
              'SERVICE_WORKER_ERROR',
              'Service Worker cài đặt thất bại (trạng thái redundant).',
            ),
          );
          return true;
        }
        if (worker.state === 'activated') {
          succeed();
          return true;
        }
        if (typeof worker.addEventListener === 'function') {
          trackedWorker = worker;
          trackedListener = () => {
            if (worker.state === 'activated') {
              succeed();
            } else if (worker.state === 'redundant') {
              fail(
                new AudioBundleError(
                  'SERVICE_WORKER_ERROR',
                  'Service Worker cài đặt thất bại (trạng thái redundant).',
                ),
              );
            }
          };
          worker.addEventListener('statechange', trackedListener);
          return true;
        }
        return false;
      };

      (async () => {
        if (this.registerServiceWorker) {
          try {
            await this.registerServiceWorker();
          } catch (err) {
            if (settled || signal?.aborted) return;
            fail(
              new AudioBundleError(
                'SERVICE_WORKER_ERROR',
                'Không thể đăng ký Service Worker cho chế độ ngoại tuyến.',
                { cause: err },
              ),
            );
            return;
          }
        }

        if (settled || signal?.aborted) return;

        let reg: ServiceWorkerRegistrationLike | undefined;
        let hasGetRegistration = false;
        if (typeof this.serviceWorker!.getRegistration === 'function') {
          hasGetRegistration = true;
          try {
            reg = await this.serviceWorker!.getRegistration();
          } catch (err) {
            if (settled || signal?.aborted) return;
            fail(
              new AudioBundleError(
                'SERVICE_WORKER_ERROR',
                'Không thể kiểm tra trạng thái Service Worker.',
                { cause: err },
              ),
            );
            return;
          }
        }

        if (settled || signal?.aborted) return;

        const pendingWorker = reg?.installing ?? reg?.waiting ?? null;
        if (pendingWorker && watchPendingWorker(pendingWorker)) {
          return;
        }

        if (hasGetRegistration) {
          if (reg && !reg.installing && !reg.waiting && reg.active) {
            succeed();
            return;
          }
        } else if (this.serviceWorker!.controller) {
          succeed();
          return;
        }

        try {
          const readyReg = await Promise.resolve(this.serviceWorker!.ready);
          if (settled || signal?.aborted) return;

          const readyPending = readyReg?.installing ?? readyReg?.waiting ?? null;
          if (readyPending && watchPendingWorker(readyPending)) {
            return;
          }

          if (!readyReg?.active) {
            fail(
              new AudioBundleError(
                'SERVICE_WORKER_ERROR',
                'Service Worker chưa có worker đang hoạt động (active).',
              ),
            );
            return;
          }
          succeed();
        } catch (err) {
          if (settled || signal?.aborted) return;
          fail(
            new AudioBundleError(
              'SERVICE_WORKER_ERROR',
              'Service Worker gặp lỗi khi khởi tạo bộ nhớ đệm ngoại tuyến.',
              { cause: err },
            ),
          );
        }
      })();
    });
  }

  private async downloadAndVerifyPack(
    pack: PackManifestEntry,
    onBytesReceived: (deltaBytes: number) => void,
    signal?: AbortSignal,
  ): Promise<ArrayBuffer> {
    if (!this.cryptoSubtle) {
      throw new AudioBundleError(
        'CRYPTO_UNAVAILABLE',
        'Trình duyệt không hỗ trợ WebCrypto SHA-256 (crypto.subtle).',
        { packId: pack.id },
      );
    }

    const url = resolveAssetUrl(pack.url, this.baseUrl);
    let response: Response;
    try {
      response = await this.fetchFn(url, { signal, cache: 'no-cache' });
    } catch (err) {
      if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
        throw new AudioBundleError('ABORTED', 'Đã hủy tải gói âm thanh.', {
          packId: pack.id,
          cause: err,
        });
      }
      throw new AudioBundleError(
        'NETWORK_ERROR',
        `Không thể tải gói âm thanh "${pack.id}" (${url}). Kiểm tra kết nối mạng rồi thử lại.`,
        { packId: pack.id, cause: err },
      );
    }

    if (!response.ok) {
      throw new AudioBundleError(
        'HTTP_ERROR',
        `Máy chủ trả lỗi HTTP ${response.status} khi tải gói "${pack.id}".`,
        { packId: pack.id },
      );
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
      throw new AudioBundleError(
        'HTML_FALLBACK_RESPONSE',
        `Nhận nhầm trang HTML thay vì dữ liệu âm thanh cho gói "${pack.id}" (Content-Type: ${contentType}).`,
        { packId: pack.id },
      );
    }

    let buffer: ArrayBuffer;
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalReceived = 0;

      try {
        while (true) {
          if (signal?.aborted) {
            await reader.cancel().catch(() => {});
            throw new AudioBundleError('ABORTED', 'Đã hủy tải gói âm thanh.', {
              packId: pack.id,
            });
          }
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            chunks.push(value);
            totalReceived += value.byteLength;
            onBytesReceived(value.byteLength);
          }
        }
      } catch (err) {
        if (err instanceof AudioBundleError) throw err;
        if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
          throw new AudioBundleError('ABORTED', 'Đã hủy tải gói âm thanh.', {
            packId: pack.id,
            cause: err,
          });
        }
        throw new AudioBundleError(
          'NETWORK_ERROR',
          `Đường truyền bị gián đoạn khi tải gói "${pack.id}".`,
          { packId: pack.id, cause: err },
        );
      }

      const combined = new Uint8Array(totalReceived);
      let offset = 0;
      for (const chunk of chunks) {
        combined.set(chunk, offset);
        offset += chunk.byteLength;
      }
      buffer = combined.buffer;
    } else {
      buffer = await response.arrayBuffer();
      onBytesReceived(buffer.byteLength);
    }

    if ((!contentType || contentType.startsWith('text/')) && looksLikeHtmlPrefix(buffer)) {
      throw new AudioBundleError(
        'HTML_FALLBACK_RESPONSE',
        `Dữ liệu gói "${pack.id}" là HTML fallback thay vì gói âm thanh nhị phân.`,
        { packId: pack.id },
      );
    }

    if (buffer.byteLength !== pack.size) {
      throw new AudioBundleError(
        'SIZE_MISMATCH',
        `Gói "${pack.id}" bị thiếu hoặc sai dung lượng (${buffer.byteLength} / ${pack.size} bytes).`,
        { packId: pack.id },
      );
    }

    const digestBuffer = await this.cryptoSubtle.digest('SHA-256', buffer);
    const actualSha = bufferToHex(digestBuffer);
    if (actualSha !== pack.sha256.toLowerCase()) {
      throw new AudioBundleError(
        'CHECKSUM_MISMATCH',
        `Gói "${pack.id}" không khớp mã kiểm tra SHA-256.`,
        { packId: pack.id },
      );
    }

    return buffer;
  }

  /**
   * Xác minh kho âm và chờ bản giao diện ngoại tuyến sẵn sàng.
   */
  public async ensureReady(options: EnsureReadyOptions = {}): Promise<AudioBundleResult> {
    const { onProgress, signal, verifyIntegrity = false } = options;

    if (signal?.aborted) {
      throw new AudioBundleError('ABORTED', 'Đã hủy tải kho âm thanh.');
    }

    const emitProgress = (
      partial: Omit<AudioBundleProgress, 'totalBytes' | 'percent' | 'formattedProgress' | 'totalPacks'>,
    ) => {
      const clampedLoaded = Math.min(this.totalBytes, Math.max(0, partial.loadedBytes));
      const percent =
        this.totalBytes > 0
          ? Math.min(100, Math.round((clampedLoaded / this.totalBytes) * 1000) / 10)
          : 100;
      onProgress?.({
        ...partial,
        loadedBytes: clampedLoaded,
        totalBytes: this.totalBytes,
        percent,
        formattedProgress: formatByteProgress(clampedLoaded, this.totalBytes),
        totalPacks: this.packs.length,
      });
    };

    emitProgress({
      phase: 'checking',
      loadedBytes: 0,
      completedPacks: 0,
      skippedPacks: 0,
      swReady: false,
      fastPath: false,
    });

    try {
      await this.cache.init();
    } catch (err) {
      throw mapCacheError(err);
    }

    if (signal?.aborted) {
      throw new AudioBundleError('ABORTED', 'Đã hủy tải kho âm thanh.');
    }

    let installedIds: string[];
    try {
      installedIds = await this.cache.getInstalledPackIds(this.packVersion);
    } catch (err) {
      throw mapCacheError(err);
    }

    if (signal?.aborted) {
      throw new AudioBundleError('ABORTED', 'Đã hủy tải kho âm thanh.');
    }

    const installedSet = new Set(installedIds);

    // Fast-path (< 500ms) cho các lần mở app sau khi tất cả pack đã được verify trước đó
    if (
      !verifyIntegrity &&
      this.hasFastMarker() &&
      this.packs.every((p) => installedSet.has(p.id))
    ) {
      emitProgress({
        phase: 'waiting_sw',
        loadedBytes: this.totalBytes,
        completedPacks: this.packs.length,
        skippedPacks: this.packs.length,
        swReady: false,
        fastPath: true,
      });

      const swReady = await this.waitForServiceWorkerReady(signal);
      await this.verifyIndex?.();
      if (signal?.aborted) {
        throw new AudioBundleError('ABORTED', 'Đã hủy tải kho âm thanh.');
      }
      emitProgress({
        phase: 'ready',
        loadedBytes: this.totalBytes,
        completedPacks: this.packs.length,
        skippedPacks: this.packs.length,
        swReady,
        fastPath: true,
      });

      return {
        ready: true,
        fastPath: true,
        swReady,
        loadedBytes: this.totalBytes,
        totalBytes: this.totalBytes,
        formattedTotal: formatBytesMiB(this.totalBytes),
        completedPacks: this.packs.length,
        totalPacks: this.packs.length,
        downloadedPacks: 0,
        skippedPacks: this.packs.length,
      };
    }

    this.setFastMarker(false);

    // Kiểm tra từng pack hiện có để resume chính xác các gói thiếu hoặc sai metadata/checksum
    const pendingPacks: PackManifestEntry[] = [];
    let skippedPacks = 0;
    let committedBytes = 0;

    for (const pack of this.packs) {
      if (signal?.aborted) {
        throw new AudioBundleError('ABORTED', 'Đã hủy kiểm tra gói âm thanh.');
      }

      if (!installedSet.has(pack.id)) {
        pendingPacks.push(pack);
        continue;
      }

      let record: CachedAudioPackRecord | null = null;
      try {
        record = await this.cache.getPackRecord(this.packVersion, pack.id);
      } catch (err) {
        throw mapCacheError(err, pack.id);
      }

      let isRecordValid = Boolean(
        record &&
          record.sha256.toLowerCase() === pack.sha256.toLowerCase() &&
          record.byteLength === pack.size &&
          record.data &&
          record.data.byteLength === pack.size,
      );

      if (isRecordValid && record && this.cryptoSubtle) {
        const storedDigest = await this.cryptoSubtle.digest('SHA-256', record.data);
        if (signal?.aborted) {
          throw new AudioBundleError('ABORTED', 'Đã hủy kiểm tra gói âm thanh.');
        }
        if (bufferToHex(storedDigest) !== pack.sha256.toLowerCase()) {
          isRecordValid = false;
        }
      }

      if (isRecordValid) {
        skippedPacks += 1;
        committedBytes += pack.size;
      } else {
        pendingPacks.push(pack);
      }
    }

    let completedPacks = skippedPacks;
    let downloadedPacks = 0;
    const inFlightBytes = new Map<string, number>();

    const getCurrentLoadedBytes = (): number => {
      let active = 0;
      for (const b of inFlightBytes.values()) active += b;
      return committedBytes + active;
    };

    emitProgress({
      phase: pendingPacks.length > 0 ? 'downloading' : 'waiting_sw',
      loadedBytes: committedBytes,
      completedPacks,
      skippedPacks,
      swReady: false,
      fastPath: false,
    });

    if (pendingPacks.length > 0) {
      let nextIndex = 0;
      let firstError: AudioBundleError | null = null;
      const internalController = new AbortController();

      const onExternalAbort = () => {
        internalController.abort();
      };
      if (signal) {
        if (signal.aborted) {
          throw new AudioBundleError('ABORTED', 'Đã hủy tải kho âm thanh.');
        }
        signal.addEventListener('abort', onExternalAbort, { once: true });
      }

      const worker = async () => {
        while (!firstError) {
          const idx = nextIndex;
          nextIndex += 1;
          if (idx >= pendingPacks.length) return;

          const pack = pendingPacks[idx];
          inFlightBytes.set(pack.id, 0);

          try {
            const buffer = await this.downloadAndVerifyPack(
              pack,
              (delta) => {
                const prev = inFlightBytes.get(pack.id) ?? 0;
                inFlightBytes.set(pack.id, Math.min(pack.size, prev + delta));
                emitProgress({
                  phase: 'downloading',
                  loadedBytes: getCurrentLoadedBytes(),
                  completedPacks,
                  skippedPacks,
                  swReady: false,
                  fastPath: false,
                  currentPackId: pack.id,
                });
              },
              internalController.signal,
            );

            await this.cache.savePack({
              version: this.packVersion,
              packId: pack.id,
              data: buffer,
              sha256: pack.sha256,
              byteLength: pack.size,
            });

            inFlightBytes.delete(pack.id);
            committedBytes += pack.size;
            completedPacks += 1;
            downloadedPacks += 1;

            emitProgress({
              phase: 'downloading',
              loadedBytes: getCurrentLoadedBytes(),
              completedPacks,
              skippedPacks,
              swReady: false,
              fastPath: false,
              currentPackId: pack.id,
            });
          } catch (err) {
            inFlightBytes.delete(pack.id);
            const mapped = mapCacheError(err, pack.id);
            if (!firstError) {
              firstError = mapped;
              internalController.abort();
            }
            return;
          }
        }
      };

      const workerCount = Math.min(this.concurrency, pendingPacks.length);
      try {
        await Promise.all(Array.from({ length: workerCount }, () => worker()));
      } finally {
        if (signal) {
          signal.removeEventListener('abort', onExternalAbort);
        }
      }

      if (firstError) {
        throw firstError;
      }
    }

    emitProgress({
      phase: 'waiting_sw',
      loadedBytes: this.totalBytes,
      completedPacks: this.packs.length,
      skippedPacks,
      swReady: false,
      fastPath: false,
    });

    if (signal?.aborted) {
      throw new AudioBundleError('ABORTED', 'Đã hủy tải kho âm thanh.');
    }

    const swReady = await this.waitForServiceWorkerReady(signal);
    await this.verifyIndex?.();
    if (signal?.aborted) {
      throw new AudioBundleError('ABORTED', 'Đã hủy tải kho âm thanh.');
    }

    this.setFastMarker(true);

    emitProgress({
      phase: 'ready',
      loadedBytes: this.totalBytes,
      completedPacks: this.packs.length,
      skippedPacks,
      swReady,
      fastPath: false,
    });

    return {
      ready: true,
      fastPath: false,
      swReady,
      loadedBytes: this.totalBytes,
      totalBytes: this.totalBytes,
      formattedTotal: formatBytesMiB(this.totalBytes),
      completedPacks: this.packs.length,
      totalPacks: this.packs.length,
      downloadedPacks,
      skippedPacks,
    };
  }
}
