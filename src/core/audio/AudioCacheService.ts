// IndexedDB v2 is shared with the prior build. The former clip store is left intact for rollback.
export const DB_NAME = 'VietnamesePhonicsAudioCache';
export const DB_VERSION = 2;
export const STORE_NAME = 'audio_clips';
export const PACK_STORE_NAME = 'audio_packs';

const PACK_KEY_SEPARATOR = '::';

export type AudioCacheErrorCode =
  | 'INDEXEDDB_UNAVAILABLE'
  | 'BLOCKED'
  | 'QUOTA_EXCEEDED'
  | 'TRANSACTION_ABORTED'
  | 'TRANSACTION_ERROR'
  | 'OPEN_FAILED'
  | 'INVALID_ARGUMENT';

export class AudioCacheError extends Error {
  public readonly code: AudioCacheErrorCode;
  public readonly cause?: unknown;

  constructor(code: AudioCacheErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'AudioCacheError';
    this.code = code;
    this.cause = cause;
  }
}

export interface CachedAudioPackRecord {
  packKey: string; // `${version}::${packId}`
  version: string;
  packId: string;
  data: ArrayBuffer;
  sha256: string;
  byteLength: number;
  createdAt: number;
}

export interface SaveAudioPackInput {
  version: string;
  packId: string;
  data: ArrayBuffer;
  sha256: string;
  byteLength?: number;
}

function isQuotaExceededDomError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { name?: unknown; code?: unknown };
  return (
    record.name === 'QuotaExceededError' ||
    record.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    record.code === 22 ||
    record.code === 1014
  );
}

function classifyTransactionError(
  err: unknown,
  fallbackCode: AudioCacheErrorCode,
  fallbackMessage: string,
): AudioCacheError {
  if (err instanceof AudioCacheError) return err;
  if (isQuotaExceededDomError(err)) {
    return new AudioCacheError(
      'QUOTA_EXCEEDED',
      'Thiết bị không đủ dung lượng lưu trữ offline (QuotaExceededError). Hãy giải phóng thêm bộ nhớ rồi thử lại.',
      err,
    );
  }
  const msg = err instanceof Error ? err.message : fallbackMessage;
  return new AudioCacheError(fallbackCode, msg, err);
}

function makePackKey(version: string, packId: string): string {
  if (!version || version.includes(PACK_KEY_SEPARATOR)) {
    throw new AudioCacheError('INVALID_ARGUMENT', `Invalid pack version: "${version}"`);
  }
  if (!packId || packId.includes(PACK_KEY_SEPARATOR)) {
    throw new AudioCacheError('INVALID_ARGUMENT', `Invalid packId: "${packId}"`);
  }
  return `${version}${PACK_KEY_SEPARATOR}${packId}`;
}

function parsePackKey(key: unknown): { version: string; packId: string } | null {
  if (typeof key !== 'string') return null;
  const idx = key.indexOf(PACK_KEY_SEPARATOR);
  if (idx <= 0 || idx === key.length - PACK_KEY_SEPARATOR.length) return null;
  const version = key.slice(0, idx);
  const packId = key.slice(idx + PACK_KEY_SEPARATOR.length);
  if (!version || !packId || packId.includes(PACK_KEY_SEPARATOR)) return null;
  return { version, packId };
}

export class AudioCacheService {

  private static instance: AudioCacheService;
  private db: IDBDatabase | null = null;
  private openPromise: Promise<IDBDatabase> | null = null;
  private openEpoch = 0;
  private pendingOpen: {
    epoch: number;
    blocked: boolean;
    abandoned: boolean;
    settled: boolean;
    abortWaiter?: (err: AudioCacheError) => void;
  } | null = null;
  private constructor() {}

  public static getInstance(): AudioCacheService {
    if (!AudioCacheService.instance) {
      AudioCacheService.instance = new AudioCacheService();
    }
    return AudioCacheService.instance;
  }

  /**
   * Đóng kết nối IndexedDB hiện tại và reset trạng thái chờ (an toàn cho versionchange/testing).
   */
  public close(): void {
    this.openEpoch += 1;
    const pending = this.pendingOpen;
    this.pendingOpen = null;
    if (pending) {
      pending.abandoned = true;
      pending.abortWaiter?.(
        new AudioCacheError('TRANSACTION_ABORTED', 'Kết nối IndexedDB đã bị đóng trước khi hoàn tất.'),
      );
    }

    const activeDb = this.db;
    this.db = null;
    this.openPromise = null;
    if (activeDb) {
      try {
        activeDb.close();
      } catch {
        // Ignore close errors
      }
    }
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.db) return Promise.resolve(this.db);
    if (this.openPromise) return this.openPromise;

    if (this.pendingOpen && !this.pendingOpen.settled && this.pendingOpen.blocked) {
      return Promise.reject(
        new AudioCacheError(
          'BLOCKED',
          'Cơ sở dữ liệu âm thanh đang bị khóa bởi tab khác. Vui lòng đóng các tab khác của ứng dụng rồi thử lại.',
        ),
      );
    }

    if (typeof indexedDB === 'undefined') {
      return Promise.reject(
        new AudioCacheError('INDEXEDDB_UNAVAILABLE', 'IndexedDB không khả dụng trong môi trường này.'),
      );
    }

    const epoch = this.openEpoch;
    const state: NonNullable<AudioCacheService['pendingOpen']> = {
      epoch,
      blocked: false,
      abandoned: false,
      settled: false,
    };
    this.pendingOpen = state;

    const promise = new Promise<IDBDatabase>((resolve, reject) => {
      let callerSettled = false;
      const rejectCaller = (err: AudioCacheError) => {
        if (callerSettled) return;
        callerSettled = true;
        reject(err);
      };
      state.abortWaiter = rejectCaller;

      let request: IDBOpenDBRequest;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        state.settled = true;
        if (this.pendingOpen === state) this.pendingOpen = null;
        rejectCaller(new AudioCacheError('OPEN_FAILED', 'Không thể mở kết nối IndexedDB.', err));
        return;
      }

      request.onupgradeneeded = (event) => {
        const upgradeDb = (event.target as IDBOpenDBRequest).result;
        if (!upgradeDb.objectStoreNames.contains(STORE_NAME)) {
          upgradeDb.createObjectStore(STORE_NAME, { keyPath: 'wordKey' });
        }
        if (!upgradeDb.objectStoreNames.contains(PACK_STORE_NAME)) {
          upgradeDb.createObjectStore(PACK_STORE_NAME, { keyPath: 'packKey' });
        }
      };

      request.onblocked = () => {
        state.blocked = true;
        state.abandoned = true;
        rejectCaller(
          new AudioCacheError(
            'BLOCKED',
            'Cơ sở dữ liệu âm thanh đang bị khóa bởi tab khác. Vui lòng đóng các tab khác của ứng dụng rồi thử lại.',
          ),
        );
      };

      request.onerror = () => {
        state.settled = true;
        if (this.pendingOpen === state) this.pendingOpen = null;
        rejectCaller(
          classifyTransactionError(
            request.error,
            'OPEN_FAILED',
            'Không thể mở IndexedDB cho kho âm thanh offline.',
          ),
        );
      };

      request.onsuccess = (event) => {
        state.settled = true;
        if (this.pendingOpen === state) this.pendingOpen = null;

        const openedDb = (event.target as IDBOpenDBRequest).result;

        if (state.abandoned || state.epoch !== this.openEpoch) {
          // Request was rejected (e.g. via onblocked) or invalidated by close(): close late connection.
          try {
            openedDb.close();
          } catch {
            // Ignore
          }
          rejectCaller(
            new AudioCacheError('TRANSACTION_ABORTED', 'Kết nối IndexedDB đã bị đóng trước khi hoàn tất.'),
          );
          return;
        }

        openedDb.onversionchange = () => {
          if (this.db === openedDb) {
            this.db = null;
            this.openPromise = null;
          }
          try {
            openedDb.close();
          } catch {
            // Ignore
          }
        };

        openedDb.onclose = () => {
          if (this.db === openedDb) {
            this.db = null;
            this.openPromise = null;
          }
        };

        this.db = openedDb;
        callerSettled = true;
        resolve(openedDb);
      };
    }).finally(() => {
      if (this.openPromise === promise) {
        this.openPromise = null;
      }
    });

    this.openPromise = promise;
    return promise;
  }

  public async init(): Promise<void> {
    await this.openDatabase();
  }

  private requirePersistentDb(): Promise<IDBDatabase> {
    return this.openDatabase();
  }

  private runDbTransaction<T>(
    db: IDBDatabase,
    storeName: string,
    mode: IDBTransactionMode,
    contextLabel: string,
    setup: (
      store: IDBObjectStore,
      setResult: (value: T) => void,
      trackError: (req: IDBRequest) => void,
    ) => void,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      let settled = false;
      let hasResult = false;
      let resultValue: T;
      let lastRequestError: unknown = null;
      let tx: IDBTransaction;

      const finishError = (code: AudioCacheErrorCode, message: string) => {
        if (settled) return;
        settled = true;
        reject(classifyTransactionError(lastRequestError ?? tx?.error, code, message));
      };

      const trackError = (req: IDBRequest) => {
        req.onerror = () => {
          lastRequestError = req.error;
        };
      };

      const setResult = (value: T) => {
        hasResult = true;
        resultValue = value;
      };

      try {
        tx = db.transaction(storeName, mode);
      } catch (err) {
        reject(classifyTransactionError(err, 'TRANSACTION_ERROR', `Không thể mở transaction ${contextLabel}.`));
        return;
      }

      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(hasResult ? resultValue : (undefined as T));
      };
      tx.onerror = () => finishError('TRANSACTION_ERROR', `Lỗi transaction ${contextLabel}.`);
      tx.onabort = () => finishError('TRANSACTION_ABORTED', `Giao dịch ${contextLabel} bị hủy.`);

      try {
        setup(tx.objectStore(storeName), setResult, trackError);
      } catch (err) {
        if (!settled) {
          settled = true;
          reject(classifyTransactionError(err, 'TRANSACTION_ERROR', `Lỗi thực thi ${contextLabel}.`));
        }
      }
    });
  }

  /**
   * Lưu một gói âm tiết offline vào `audio_packs`.
   * Bắt buộc chờ `tx.oncomplete`, tuyệt đối không fallback sang RAM, phân loại rõ `QuotaExceededError`.
   */
  public async savePack(input: SaveAudioPackInput): Promise<void> {
    const packKey = makePackKey(input.version, input.packId);
    const db = await this.requirePersistentDb();

    const record: CachedAudioPackRecord = {
      packKey,
      version: input.version,
      packId: input.packId,
      data: input.data,
      sha256: input.sha256,
      byteLength: input.byteLength ?? input.data.byteLength,
      createdAt: Date.now(),
    };

    await this.runDbTransaction<void>(db, PACK_STORE_NAME, 'readwrite', 'lưu audio pack', (store, _setResult, trackError) => {
      trackError(store.put(record));
    });
  }

  /**
   * Đọc metadata + payload của một gói âm tiết từ `audio_packs`.
   */
  public async getPackRecord(version: string, packId: string): Promise<CachedAudioPackRecord | null> {
    const packKey = makePackKey(version, packId);
    const db = await this.requirePersistentDb();

    return this.runDbTransaction<CachedAudioPackRecord | null>(
      db,
      PACK_STORE_NAME,
      'readonly',
      'đọc audio pack',
      (store, setResult, trackError) => {
        setResult(null);
        const req = store.get(packKey);
        trackError(req);
        req.onsuccess = () => {
          setResult((req.result as CachedAudioPackRecord | undefined) ?? null);
        };
      },
    );
  }

  /**
   * Đọc dữ liệu nhị phân `ArrayBuffer` của một gói âm tiết từ `audio_packs`.
   */
  public async getPack(version: string, packId: string): Promise<ArrayBuffer | null> {
    const record = await this.getPackRecord(version, packId);
    return record ? record.data : null;
  }

  /**
   * Liệt kê danh sách `packId` đã lưu cho `version` (không đọc ArrayBuffer vào RAM).
   */
  public async getInstalledPackIds(version: string): Promise<string[]> {
    if (!version) {
      throw new AudioCacheError('INVALID_ARGUMENT', 'Version không được rỗng.');
    }
    const db = await this.requirePersistentDb();

    return this.runDbTransaction<string[]>(
      db,
      PACK_STORE_NAME,
      'readonly',
      'liệt kê audio packs',
      (store, setResult, trackError) => {
        setResult([]);
        const req = store.getAllKeys();
        trackError(req);
        req.onsuccess = () => {
          const ids: string[] = [];
          const keys = (req.result as unknown[]) || [];
          for (const key of keys) {
            const parsed = parsePackKey(key);
            if (parsed && parsed.version === version) {
              ids.push(parsed.packId);
            }
          }
          setResult(ids);
        };
      },
    );
  }

}

export const audioCacheService = AudioCacheService.getInstance();
