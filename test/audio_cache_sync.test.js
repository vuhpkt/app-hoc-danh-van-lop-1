import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AudioCacheError,
  AudioCacheService,
  audioCacheService,
} from '../src/core/audio/AudioCacheService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

/**
 * Lightweight deterministic IndexedDB mock for testing:
 * - v1 -> v2 upgrade preserving existing stores
 * - onblocked & db.onversionchange
 * - tx.oncomplete vs tx.onerror / tx.onabort
 * - QuotaExceededError simulation & byte quota enforcement
 */
function createMockIndexedDB(options = {}) {
  const stores = new Map();
  let currentVersion = options.initialVersion ?? 0;

  if (options.initialStores) {
    for (const [storeName, spec] of Object.entries(options.initialStores)) {
      stores.set(storeName, {
        keyPath: spec.keyPath,
        records: new Map(spec.records ?? []),
      });
    }
  }
  if (currentVersion >= 1 && !stores.has('audio_clips')) {
    stores.set('audio_clips', { keyPath: 'wordKey', records: new Map() });
  }
  if (currentVersion >= 2 && !stores.has('audio_packs')) {
    stores.set('audio_packs', { keyPath: 'packKey', records: new Map() });
  }

  let totalPackBytesLimit = options.totalPackBytesLimit ?? Infinity;
  let forceBlockedNextOpen = options.forceBlocked ?? false;
  let blockedThenLateSuccess = options.blockedThenLateSuccess ?? false;
  let deferTxComplete = options.deferTxComplete ?? false;
  let abortOnPut = options.abortOnPut ?? false;
  let putErrorFactory = options.putErrorFactory ?? null;
  let openError = options.openError ?? null;

  const openConnections = new Set();
  const deferredTxCallbacks = [];
  const blockedPendingHandlers = [];
  let openCallCount = 0;

  function calcStoredPackBytes() {
    const packStore = stores.get('audio_packs');
    if (!packStore) return 0;
    let sum = 0;
    for (const rec of packStore.records.values()) {
      sum += rec?.data?.byteLength ?? rec?.byteLength ?? 0;
    }
    return sum;
  }

  function makeDOMStringList(names) {
    return {
      contains: (name) => names.includes(name),
      get length() {
        return names.length;
      },
      item: (i) => names[i] ?? null,
      [Symbol.iterator]: () => names[Symbol.iterator](),
    };
  }

  function createDatabaseHandle(version) {
    const db = {
      name: 'VietnamesePhonicsAudioCache',
      version,
      closed: false,
      onversionchange: null,
      onclose: null,
      get objectStoreNames() {
        return makeDOMStringList(Array.from(stores.keys()));
      },
      createObjectStore(name, opts = {}) {
        if (!stores.has(name)) {
          stores.set(name, {
            keyPath: opts.keyPath ?? null,
            records: new Map(),
          });
        }
        return createObjectStoreView(name, null);
      },
      close() {
        if (!db.closed) {
          db.closed = true;
          openConnections.delete(db);
          if (typeof db.onclose === 'function') {
            queueMicrotask(() => db.onclose?.({ target: db }));
          }
        }
      },
      transaction(storeNames, mode = 'readonly') {
        if (db.closed) {
          throw new Error('InvalidStateError: database connection is closing');
        }
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        for (const name of names) {
          if (!stores.has(name)) {
            throw new Error(`NotFoundError: store ${name} not found`);
          }
        }

        const snapshots = new Map();
        if (mode === 'readwrite') {
          for (const name of names) {
            snapshots.set(name, new Map(stores.get(name).records));
          }
        }
        const rollback = () => {
          for (const [name, snap] of snapshots.entries()) {
            stores.get(name).records = new Map(snap);
          }
        };

        options.onTransaction?.(names, mode);

        const tx = {
          mode,
          error: null,
          aborted: false,
          oncomplete: null,
          onerror: null,
          onabort: null,
          _pendingOps: 0,
          _settled: false,
          _rollback: rollback,
          abort() {
            if (tx._settled) return;
            tx.aborted = true;
            tx._settled = true;
            rollback();
            tx.error = tx.error ?? Object.assign(new Error('Transaction aborted'), { name: 'AbortError' });
            queueMicrotask(() => tx.onabort?.({ target: tx }));
          },
          objectStore(name) {
            if (!names.includes(name)) {
              throw new Error(`NotFoundError: store ${name} not in transaction`);
            }
            return createObjectStoreView(name, tx);
          },
        };

        tx._scheduleMaybeComplete = () => {
          if (tx._settled || tx.aborted) return;
          if (tx._pendingOps === 0) {
            if (deferTxComplete && names.includes('audio_packs')) {
              deferredTxCallbacks.push(() => {
                if (tx._settled || tx.aborted) return;
                tx._settled = true;
                tx.oncomplete?.({ target: tx });
              });
              return;
            }
            tx._settled = true;
            queueMicrotask(() => {
              if (!tx.aborted) tx.oncomplete?.({ target: tx });
            });
          }
        };

        // Ensure even an empty transaction completes if no requests were issued
        queueMicrotask(() => tx._scheduleMaybeComplete());

        return tx;
      },
    };
    openConnections.add(db);
    return db;
  }

  function createObjectStoreView(storeName, tx) {
    const storeState = stores.get(storeName);

    function runRequest(executor, isPut = false) {
      const req = {
        result: undefined,
        error: null,
        onsuccess: null,
        onerror: null,
      };
      if (tx) tx._pendingOps += 1;

      queueMicrotask(() => {
        if (tx?.aborted) return;
        try {
          const result = executor();
          req.result = result;
          req.onsuccess?.({ target: req });

          if (tx && isPut && abortOnPut && storeName === 'audio_packs') {
            tx.aborted = true;
            tx._settled = true;
            tx._rollback();
            tx.error = Object.assign(new Error('Simulated abort after put'), { name: 'AbortError' });
            queueMicrotask(() => tx.onabort?.({ target: tx }));
            return;
          }

          if (tx) {
            tx._pendingOps -= 1;
            tx._scheduleMaybeComplete();
          }
        } catch (err) {
          req.error = err;
          if (tx) {
            tx.error = err;
          }
          req.onerror?.({ target: req });
          if (tx && !tx._settled) {
            tx._settled = true;
            tx.aborted = true;
            tx._rollback();
            queueMicrotask(() => {
              tx.onerror?.({ target: tx });
              tx.onabort?.({ target: tx });
            });
          }
        }
      });

      return req;
    }

    return {
      get(key) {
        return runRequest(() => storeState.records.get(key));
      },
      getAllKeys() {
        return runRequest(() => Array.from(storeState.records.keys()));
      },
      put(value) {
        return runRequest(() => {
          if (storeName === 'audio_packs') {
            if (putErrorFactory) {
              throw putErrorFactory(value);
            }
            const incomingBytes = value?.data?.byteLength ?? value?.byteLength ?? 0;
            const existing = storeState.records.get(value[storeState.keyPath]);
            const existingBytes = existing?.data?.byteLength ?? existing?.byteLength ?? 0;
            if (calcStoredPackBytes() - existingBytes + incomingBytes > totalPackBytesLimit) {
              throw Object.assign(new Error('The quota has been exceeded.'), {
                name: 'QuotaExceededError',
                code: 22,
              });
            }
          }
          const key = storeState.keyPath ? value[storeState.keyPath] : value;
          storeState.records.set(key, value);
          return key;
        }, true);
      },
      delete(key) {
        return runRequest(() => {
          storeState.records.delete(key);
          return undefined;
        });
      },
      clear() {
        return runRequest(() => {
          storeState.records.clear();
          return undefined;
        });
      },
    };
  }

  const mockIdb = {
    _stores: stores,
    _openConnections: openConnections,
    _setForceBlocked(v) {
      forceBlockedNextOpen = v;
    },
    _setDeferTxComplete(v) {
      deferTxComplete = v;
    },
    _flushPendingTxComplete() {
      while (deferredTxCallbacks.length > 0) {
        const fn = deferredTxCallbacks.shift();
        fn();
      }
    },
    _setAbortOnPut(v) {
      abortOnPut = v;
    },
    _setPutErrorFactory(fn) {
      putErrorFactory = fn;
    },
    _setTotalPackBytesLimit(limit) {
      totalPackBytesLimit = limit;
    },
    _getOpenCallCount() {
      return openCallCount;
    },
    _unblockPendingOpen() {
      forceBlockedNextOpen = false;
      while (blockedPendingHandlers.length > 0) {
        const fn = blockedPendingHandlers.shift();
        fn();
      }
    },
    _triggerVersionChange(newVersion = currentVersion + 1) {
      for (const conn of Array.from(openConnections)) {
        conn.onversionchange?.({
          oldVersion: conn.version,
          newVersion,
          target: conn,
        });
      }
    },
    open(_name, requestedVersion = 1) {
      openCallCount += 1;
      const req = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      const completeOpen = () => {
        const oldVersion = currentVersion;
        if (requestedVersion > oldVersion) {
          for (const conn of Array.from(openConnections)) {
            conn.onversionchange?.({
              oldVersion,
              newVersion: requestedVersion,
              target: conn,
            });
          }
          if (openConnections.size > 0) {
            req.onblocked?.({ target: req });
            return;
          }
        }

        const db = createDatabaseHandle(requestedVersion);
        req.result = db;

        if (requestedVersion > oldVersion) {
          currentVersion = requestedVersion;
          req.onupgradeneeded?.({
            oldVersion,
            newVersion: requestedVersion,
            target: req,
          });
        }

        req.onsuccess?.({ target: req });
      };

      queueMicrotask(() => {
        if (openError) {
          req.error = openError;
          req.onerror?.({ target: req });
          return;
        }

        if (forceBlockedNextOpen) {
          req.onblocked?.({ target: req });
          if (blockedThenLateSuccess) {
            blockedThenLateSuccess = false;
            forceBlockedNextOpen = false;
            queueMicrotask(() => {
              const lateDb = createDatabaseHandle(requestedVersion);
              req.result = lateDb;
              req.onsuccess?.({ target: req });
            });
          } else {
            blockedPendingHandlers.push(completeOpen);
          }
          return;
        }

        completeOpen();
      });

      return req;
    },
  };

  return mockIdb;
}

async function withMockIndexedDB(mockIdb, fn) {
  const prev = globalThis.indexedDB;
  audioCacheService.close();
  globalThis.indexedDB = mockIdb;
  try {
    return await fn();
  } finally {
    audioCacheService.close();
    if (prev === undefined) {
      delete globalThis.indexedDB;
    } else {
      globalThis.indexedDB = prev;
    }
  }
}

test('AudioCacheService v2 - Upgrade, Blocked/VersionChange, Persistent Packs, Quota', async (t) => {
  await t.test('1. Uses DB_VERSION = 2 and upgrades v1 -> v2 preserving audio_clips', async () => {
    const v4Buffer = new Uint8Array([1, 2, 3]).buffer;
    const v5Buffer = new Uint8Array([4, 5, 6, 7]).buffer;

    const mockIdb = createMockIndexedDB({
      initialVersion: 1,
      initialStores: {
        audio_clips: {
          keyPath: 'wordKey',
          records: [
            ['v_synced_v4_cũ', { wordKey: 'v_synced_v4_cũ', audioData: v4Buffer, mimeType: 'audio/mpeg', createdAt: 100 }],
            ['v_synced_v4_xưa', { wordKey: 'v_synced_v4_xưa', audioData: v4Buffer, mimeType: 'audio/mpeg', createdAt: 101 }],
            ['v_synced_v5_mới', { wordKey: 'v_synced_v5_mới', audioData: v5Buffer, mimeType: 'audio/mpeg', createdAt: 102 }],
          ],
        },
      },
    });

    await withMockIndexedDB(mockIdb, async () => {
      await audioCacheService.init();

      // Both stores exist after v1 -> v2 migration
      assert.ok(mockIdb._stores.has('audio_clips'), 'audio_clips must be preserved');
      assert.ok(mockIdb._stores.has('audio_packs'), 'audio_packs must be created on v2 upgrade');

      // Leave existing clip records accessible to the prior build.
      const clipRecords = mockIdb._stores.get('audio_clips').records;
      assert.equal(clipRecords.size, 3);
    });
  });

  await t.test('2. Handles onblocked (rejects with typed BLOCKED error instead of hanging) and db.onversionchange (closes db cleanly)', async () => {
    // 2a. db.onversionchange closes open connection so upgrade is unblocked
    const mockIdbVersionChange = createMockIndexedDB({ initialVersion: 2 });
    await withMockIndexedDB(mockIdbVersionChange, async () => {
      await audioCacheService.init();
      assert.equal(mockIdbVersionChange._openConnections.size, 1);

      mockIdbVersionChange._triggerVersionChange(3);
      assert.equal(mockIdbVersionChange._openConnections.size, 0, 'db.onversionchange must close open db connection immediately');
    });

    // 2b. onblocked rejects with typed AudioCacheError(BLOCKED) instead of hanging
    const mockIdbBlocked = createMockIndexedDB({ initialVersion: 1, forceBlocked: true });
    await withMockIndexedDB(mockIdbBlocked, async () => {
      await assert.rejects(
        () => audioCacheService.init(),
        (err) => err instanceof AudioCacheError && err.code === 'BLOCKED',
      );
    });
  });

  await t.test('3. savePack waits for tx.oncomplete, rejects on tx.onabort/tx.onerror, never uses memoryFallback, and classifies QuotaExceededError', async () => {
    // 3a. No IndexedDB available -> savePack and init({ forcePersistent: true }) MUST reject (never memoryFallback)
    audioCacheService.close();
    const prevIdb = globalThis.indexedDB;
    delete globalThis.indexedDB;
    try {
      await assert.rejects(
        () => audioCacheService.init(),
        (err) => err instanceof AudioCacheError && err.code === 'INDEXEDDB_UNAVAILABLE',
      );
      await assert.rejects(
        () =>
          audioCacheService.savePack({
            version: 'v1',
            packId: 'b',
            data: new Uint8Array([1, 2, 3]).buffer,
            sha256: 'abc',
          }),
        (err) => err instanceof AudioCacheError && err.code === 'INDEXEDDB_UNAVAILABLE',
      );
    } finally {
      if (prevIdb !== undefined) globalThis.indexedDB = prevIdb;
    }

    // 3b. tx.onabort after req.onsuccess -> savePack MUST reject (proves it waits for tx.oncomplete)
    const mockAbort = createMockIndexedDB({ initialVersion: 2, abortOnPut: true });
    await withMockIndexedDB(mockAbort, async () => {
      await assert.rejects(
        () =>
          audioCacheService.savePack({
            version: 'v1',
            packId: 'b',
            data: new Uint8Array([1, 2, 3, 4]).buffer,
            sha256: 'deadbeef',
          }),
        (err) => err instanceof AudioCacheError && err.code === 'TRANSACTION_ABORTED',
      );
      assert.equal(await audioCacheService.getPack('v1', 'b'), null, 'Aborted write must roll back');
    });

    // 3c. QuotaExceededError -> classified as AudioCacheError('QUOTA_EXCEEDED')
    const mockQuota = createMockIndexedDB({
      initialVersion: 2,
      putErrorFactory: () =>
        Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError', code: 22 }),
    });
    await withMockIndexedDB(mockQuota, async () => {
      await assert.rejects(
        () =>
          audioCacheService.savePack({
            version: 'v1',
            packId: 'c',
            data: new Uint8Array([5, 6, 7, 8]).buffer,
            sha256: 'cafebabe',
          }),
        (err) => err instanceof AudioCacheError && err.code === 'QUOTA_EXCEEDED',
      );
    });
  });

  await t.test('6. savePack does NOT resolve on req.onsuccess before tx.oncomplete fires', async () => {
    const mockIdb = createMockIndexedDB({ initialVersion: 2, deferTxComplete: true });
    await withMockIndexedDB(mockIdb, async () => {
      await audioCacheService.init();
      let resolved = false;
      const savePromise = audioCacheService
        .savePack({
          version: 'v1',
          packId: 'p',
          data: new Uint8Array([1, 2, 3]).buffer,
          sha256: 'sha-p',
        })
        .then(() => {
          resolved = true;
        });

      // Let req.onsuccess microtasks flush while tx.oncomplete is still deferred
      for (let i = 0; i < 6; i += 1) {
        await Promise.resolve();
      }
      assert.equal(resolved, false, 'savePack must stay pending until tx.oncomplete');

      mockIdb._flushPendingTxComplete();
      await savePromise;
      assert.equal(resolved, true);
    });
  });

  await t.test('7. onblocked closes the abandoned connection and permits retry', async () => {
    const mockIdb = createMockIndexedDB({
      initialVersion: 2,
      forceBlocked: true,
      blockedThenLateSuccess: true,
    });
    await withMockIndexedDB(mockIdb, async () => {
      await assert.rejects(() => audioCacheService.init(), { code: 'BLOCKED' });
      // Drain microtasks so late onsuccess fires and must be closed
      for (let i = 0; i < 6; i += 1) {
        await Promise.resolve();
      }
      assert.equal(mockIdb._openConnections.size, 0, 'Late onsuccess after onblocked must be closed');

      await audioCacheService.init();
      assert.equal(mockIdb._openConnections.size, 1);
    });
  });

  await t.test('9. Blocked open retries reject immediately without queuing duplicate opens, then succeed once unblocked', async () => {
    const mockIdb = createMockIndexedDB({ initialVersion: 1, forceBlocked: true });
    await withMockIndexedDB(mockIdb, async () => {
      await assert.rejects(
        () => audioCacheService.init(),
        (err) => err instanceof AudioCacheError && err.code === 'BLOCKED',
      );
      assert.equal(mockIdb._getOpenCallCount(), 1);

      // Retry while native open is still blocked: must reject immediately without issuing a 2nd open()
      await assert.rejects(
        () => audioCacheService.init(),
        (err) => err instanceof AudioCacheError && err.code === 'BLOCKED',
      );
      assert.equal(mockIdb._getOpenCallCount(), 1, 'Must not queue duplicate open while still blocked');

      // Other tab closes -> pending native open completes & gets closed cleanly
      mockIdb._unblockPendingOpen();
      for (let i = 0; i < 6; i += 1) {
        await Promise.resolve();
      }
      assert.equal(mockIdb._openConnections.size, 0, 'Abandoned blocked connection must close on late settle');

      // Next retry now opens cleanly and succeeds
      await audioCacheService.init();
      assert.equal(mockIdb._getOpenCallCount(), 2);
      assert.equal(mockIdb._openConnections.size, 1);
    });
  });

  await t.test('11. close() invalidates in-flight opens so stale connections are closed and never overwrite new db', async () => {
    const mockIdb = createMockIndexedDB({ initialVersion: 2 });
    await withMockIndexedDB(mockIdb, async () => {
      const firstInit = audioCacheService.init();
      audioCacheService.close();
      const secondInit = audioCacheService.init();

      await assert.rejects(
        () => firstInit,
        (err) => err instanceof AudioCacheError && err.code === 'TRANSACTION_ABORTED',
      );
      await secondInit;
      assert.equal(mockIdb._openConnections.size, 1, 'Stale in-flight open must be closed; only 2nd connection stays open');
    });
  });
});
