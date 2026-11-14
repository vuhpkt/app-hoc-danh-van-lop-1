import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import {
  PACKS,
  PACK_VERSION,
  TOTAL_PACK_BYTES,
} from '../src/core/audio/generatedPackManifest.ts';
import { AudioCacheError } from '../src/core/audio/AudioCacheService.ts';
import {
  AudioBundleError,
  AudioBundleLoader,
  formatByteProgress,
  formatBytesMiB,
  resolveAssetUrl,
} from '../src/core/audio/AudioBundleLoader.ts';

async function sha256Hex(buffer) {
  const digest = await webcrypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function makeMockPacks(count = 4) {
  const entries = [];
  const payloads = new Map();
  let totalBytes = 0;

  for (let i = 0; i < count; i += 1) {
    const bytes = new Uint8Array(1024 * (i + 1));
    for (let j = 0; j < bytes.length; j += 1) {
      bytes[j] = (i * 31 + j) & 0xff;
    }
    const sha256 = await sha256Hex(bytes.buffer);
    const id = `p${i}`;
    const url = `audio/packs/v1/pack_${id}.${sha256.slice(0, 8)}.bin`;
    entries.push({
      id,
      initial: id,
      url,
      size: bytes.byteLength,
      sha256,
      count: i + 1,
    });
    payloads.set(url, bytes.buffer);
    totalBytes += bytes.byteLength;
  }

  return { entries, payloads, totalBytes };
}

function createMemoryPackCache(initialRecords = []) {
  const records = new Map();
  for (const rec of initialRecords) {
    records.set(`${rec.version}::${rec.packId}`, rec);
  }
  const calls = {
    init: 0,
    purge: [],
    save: [],
    getPackRecord: [],
  };

  return {
    calls,
    records,
    async init() {
      calls.init += 1;
    },
    async purgeObsoletePacks(currentVersion) {
      calls.purge.push(currentVersion);
      let deleted = 0;
      for (const [k, rec] of Array.from(records.entries())) {
        if (rec.version !== currentVersion) {
          records.delete(k);
          deleted += 1;
        }
      }
      return deleted;
    },
    async getInstalledPackIds(version) {
      const ids = [];
      for (const rec of records.values()) {
        if (rec.version === version) {
          ids.push(rec.packId);
        }
      }
      return ids;
    },
    async getPackRecord(version, packId) {
      calls.getPackRecord.push(packId);
      return records.get(`${version}::${packId}`) ?? null;
    },
    async savePack(input) {
      calls.save.push(input.packId);
      records.set(`${input.version}::${input.packId}`, {
        packKey: `${input.version}::${input.packId}`,
        version: input.version,
        packId: input.packId,
        data: input.data,
        sha256: input.sha256,
        byteLength: input.byteLength ?? input.data.byteLength,
        createdAt: Date.now(),
      });
    },
  };
}

function createReadyServiceWorkerMock(overrides = {}) {
  return {
    controller: { state: 'activated' },
    ready: Promise.resolve({ active: { state: 'activated' } }),
    async getRegistration() {
      return { active: { state: 'activated' } };
    },
    ...overrides,
  };
}

test('1. resolveAssetUrl constructs URLs correctly with BASE_URL variants', () => {
  assert.equal(
    resolveAssetUrl('audio/packs/v1/pack_b.2cf66393.bin', './'),
    './audio/packs/v1/pack_b.2cf66393.bin',
  );
  assert.equal(
    resolveAssetUrl('/audio/packs/v1/pack_b.2cf66393.bin', '/'),
    '/audio/packs/v1/pack_b.2cf66393.bin',
  );
  assert.equal(
    resolveAssetUrl('audio/packs/v1/pack_b.2cf66393.bin', '/app-hoc-danh-van-lop-1/'),
    '/app-hoc-danh-van-lop-1/audio/packs/v1/pack_b.2cf66393.bin',
  );
  assert.equal(
    resolveAssetUrl('/audio/syllables-index.998ec77d.json', '/app-hoc-danh-van-lop-1'),
    '/app-hoc-danh-van-lop-1/audio/syllables-index.998ec77d.json',
  );
});

test('2a. rejects text/html responses from Vercel SPA catch-all rewrite without caching', async () => {
  const { entries, totalBytes } = await makeMockPacks(2);
  const cache = createMemoryPackCache();

  const fetchFn = async (url) => {
    assert.ok(url.startsWith('/app-hoc-danh-van-lop-1/'));
    return new Response('<!doctype html><html><body>App</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  };

  const loader = new AudioBundleLoader({
    cache,
    fetchFn,
    cryptoSubtle: webcrypto.subtle,
    baseUrl: '/app-hoc-danh-van-lop-1/',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx1',
    totalBytes,
    serviceWorker: createReadyServiceWorkerMock(),
  });

  await assert.rejects(
    () => loader.ensureReady(),
    (err) => err instanceof AudioBundleError && err.code === 'HTML_FALLBACK_RESPONSE',
  );
  assert.equal(cache.calls.save.length, 0);
});

test('2b. rejects truncated payloads (byteLength mismatch) and corrupted payloads (SHA-256 mismatch)', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(2);

  // Truncated payload
  {
    const cache = createMemoryPackCache();
    const fetchFn = async (url) => {
      const rel = url.replace(/^\.\//, '');
      const buf = payloads.get(rel);
      const truncated = buf.slice(0, buf.byteLength - 16);
      return new Response(truncated, {
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
      });
    };

    const loader = new AudioBundleLoader({
      cache,
      fetchFn,
      cryptoSubtle: webcrypto.subtle,
      baseUrl: './',
      packs: entries,
      packVersion: 'v1',
      indexHash: 'idx1',
      totalBytes,
      serviceWorker: createReadyServiceWorkerMock(),
    });

    await assert.rejects(
      () => loader.ensureReady(),
      (err) => err instanceof AudioBundleError && err.code === 'SIZE_MISMATCH',
    );
    assert.equal(cache.calls.save.length, 0);
  }

  // Same byteLength, flipped bit (SHA-256 mismatch)
  {
    const cache = createMemoryPackCache();
    const fetchFn = async (url) => {
      const rel = url.replace(/^\.\//, '');
      const copy = payloads.get(rel).slice(0);
      new Uint8Array(copy)[0] ^= 0xff;
      return new Response(copy, {
        status: 200,
        headers: { 'Content-Type': 'application/octet-stream' },
      });
    };

    const loader = new AudioBundleLoader({
      cache,
      fetchFn,
      cryptoSubtle: webcrypto.subtle,
      baseUrl: './',
      packs: entries,
      packVersion: 'v1',
      indexHash: 'idx1',
      totalBytes,
      serviceWorker: createReadyServiceWorkerMock(),
    });

    await assert.rejects(
      () => loader.ensureReady(),
      (err) => err instanceof AudioBundleError && err.code === 'CHECKSUM_MISMATCH',
    );
    assert.equal(cache.calls.save.length, 0);
  }
});

test('3. pack-level resume skips valid packs and preserves the previous installation', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(4);

  const validBuf0 = payloads.get(entries[0].url).slice(0);
  const corruptBuf2 = payloads.get(entries[2].url).slice(0);
  new Uint8Array(corruptBuf2)[10] ^= 0x55;

  // Seed cache with: obsolete v0 pack, valid p0, corrupted p2 (matching metadata sha256 but bit-flipped bytes!), missing p1 & p3
  const cache = createMemoryPackCache([
    {
      version: 'v0',
      packId: 'old_pack',
      data: new ArrayBuffer(128),
      sha256: 'deadbeef',
      byteLength: 128,
      createdAt: 1,
    },
    {
      version: 'v1',
      packId: entries[0].id,
      data: validBuf0,
      sha256: entries[0].sha256,
      byteLength: entries[0].size,
      createdAt: 1,
    },
    {
      version: 'v1',
      packId: entries[2].id,
      data: corruptBuf2,
      sha256: entries[2].sha256,
      byteLength: entries[2].size,
      createdAt: 1,
    },
  ]);

  const callOrder = [];
  const origPurge = cache.purgeObsoletePacks.bind(cache);
  cache.purgeObsoletePacks = async (v) => {
    callOrder.push(`purge:${v}`);
    return origPurge(v);
  };
  const origSave = cache.savePack.bind(cache);
  cache.savePack = async (input) => {
    callOrder.push(`save:${input.packId}`);
    return origSave(input);
  };

  const fetchedUrls = [];
  let inFlight = 0;
  let maxInFlight = 0;

  const fetchFn = async (url) => {
    fetchedUrls.push(url);
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 15));
    inFlight -= 1;

    const rel = url.replace(/^\.\//, '');
    const buf = payloads.get(rel);
    return new Response(buf.slice(0), {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  };

  const loader = new AudioBundleLoader({
    cache,
    fetchFn,
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx1',
    totalBytes,
    concurrency: 3,
    serviceWorker: createReadyServiceWorkerMock(),
  });

  const progressUpdates = [];
  const result = await loader.ensureReady({
    onProgress: (p) => progressUpdates.push(p),
  });

  assert.equal(result.ready, true);
  assert.equal(result.skippedPacks, 1);
  assert.equal(result.downloadedPacks, 3);

  assert.equal(callOrder.some(step => step.startsWith('purge:')), false);
  assert.ok(cache.records.has('v0::old_pack'));

  // Only p1, p2, p3 fetched; p0 was skipped
  assert.deepEqual(
    fetchedUrls.map((u) => u.replace('./audio/packs/v1/', '')).sort(),
    [entries[1].url, entries[2].url, entries[3].url].map((u) => u.replace('audio/packs/v1/', '')).sort(),
  );
  assert.ok(maxInFlight <= 3);
  assert.ok(progressUpdates.length >= 2);
  assert.equal(progressUpdates[progressUpdates.length - 1].loadedBytes, totalBytes);
});

test('4. consistent byte total display uses TOTAL_PACK_BYTES (76,593,953 bytes / 73.05 MiB)', () => {
  assert.equal(PACKS.length, 28);
  assert.equal(PACK_VERSION, 'v1');
  assert.equal(TOTAL_PACK_BYTES, 76593953);
  assert.equal(formatBytesMiB(TOTAL_PACK_BYTES), '73.05 MiB');
  assert.equal(formatByteProgress(0, TOTAL_PACK_BYTES), '0.00 / 73.05 MiB');
  assert.equal(formatByteProgress(TOTAL_PACK_BYTES, TOTAL_PACK_BYTES), '73.05 / 73.05 MiB');
  // Clamps over-reported bytes safely
  assert.equal(formatByteProgress(TOTAL_PACK_BYTES + 99999, TOTAL_PACK_BYTES), '73.05 / 73.05 MiB');
});

test('5a. gate requires BOTH all 28 packs in IndexedDB AND Service Worker readiness when SW supported', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(2);

  // Pre-seed all packs as valid
  const cache = createMemoryPackCache(
    entries.map((e) => ({
      version: 'v1',
      packId: e.id,
      data: payloads.get(e.url).slice(0),
      sha256: e.sha256,
      byteLength: e.size,
      createdAt: 1,
    })),
  );

  // SW rejects -> gate MUST fail even when all packs are already in IndexedDB
  const failingSw = {
    controller: null,
    get ready() {
      return Promise.reject(new Error('SW registration failed'));
    },
    async getRegistration() {
      return undefined;
    },
  };

  const loaderFailSw = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Should not fetch when packs already valid');
    },
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx1',
    totalBytes,
    serviceWorker: failingSw,
    swTimeoutMs: 200,
  });

  await assert.rejects(
    () => loaderFailSw.ensureReady(),
    (err) => err instanceof AudioBundleError && err.code === 'SERVICE_WORKER_ERROR',
  );

  // SW resolves after short wait -> gate succeeds
  const slowReadySw = {
    controller: null,
    ready: new Promise((resolve) =>
      setTimeout(() => resolve({ active: { state: 'activated' } }), 25),
    ),
    async getRegistration() {
      return { installing: { state: 'installing' }, active: null };
    },
  };

  const loaderPassSw = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Should not fetch when packs already valid');
    },
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx1',
    totalBytes,
    serviceWorker: slowReadySw,
    swTimeoutMs: 500,
  });

  const res = await loaderPassSw.ensureReady();
  assert.equal(res.ready, true);
  assert.equal(res.swReady, true);
});

test('5b. surfaces QuotaExceededError and BLOCKED IndexedDB errors cleanly', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(1);
  const fetchFn = async () =>
    new Response(payloads.get(entries[0].url).slice(0), {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });

  // BLOCKED error during init
  const blockedCache = createMemoryPackCache();
  blockedCache.init = async () => {
    throw new AudioCacheError('BLOCKED', 'Database blocked by another tab');
  };
  const loaderBlocked = new AudioBundleLoader({
    cache: blockedCache,
    fetchFn,
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx1',
    totalBytes,
    serviceWorker: createReadyServiceWorkerMock(),
  });
  await assert.rejects(
    () => loaderBlocked.ensureReady(),
    (err) => err instanceof AudioBundleError && err.code === 'BLOCKED',
  );

  // QUOTA_EXCEEDED error during savePack
  const quotaCache = createMemoryPackCache();
  quotaCache.savePack = async () => {
    throw new AudioCacheError('QUOTA_EXCEEDED', 'Quota exceeded');
  };
  const loaderQuota = new AudioBundleLoader({
    cache: quotaCache,
    fetchFn,
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx1',
    totalBytes,
    serviceWorker: createReadyServiceWorkerMock(),
  });
  await assert.rejects(
    () => loaderQuota.ensureReady(),
    (err) => err instanceof AudioBundleError && err.code === 'QUOTA_EXCEEDED',
  );
});

test('6. subsequent visits use <500ms fast-path without re-reading ArrayBuffers or fetching', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(3);
  const cache = createMemoryPackCache();
  const storageMap = new Map();
  const storage = {
    getItem: (k) => storageMap.get(k) ?? null,
    setItem: (k, v) => storageMap.set(k, v),
    removeItem: (k) => storageMap.delete(k),
  };

  let fetchCalls = 0;
  const fetchFn = async (url) => {
    fetchCalls += 1;
    const rel = url.replace(/^\.\//, '');
    return new Response(payloads.get(rel).slice(0), {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  };

  // Cold first visit
  const coldLoader = new AudioBundleLoader({
    cache,
    fetchFn,
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_fast',
    totalBytes,
    serviceWorker: createReadyServiceWorkerMock(),
    storage,
  });
  const firstRes = await coldLoader.ensureReady();
  assert.equal(firstRes.fastPath, false);
  assert.equal(fetchCalls, 3);

  // Warm subsequent visit
  cache.calls.getPackRecord.length = 0;
  const warmLoader = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Warm fast-path should not fetch');
    },
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_fast',
    totalBytes,
    serviceWorker: createReadyServiceWorkerMock(),
    storage,
  });

  const t0 = performance.now();
  const isFast = await warmLoader.checkFastReady();
  const warmRes = await warmLoader.ensureReady();
  const elapsedMs = performance.now() - t0;

  assert.equal(isFast, true);
  assert.equal(warmRes.fastPath, true);
  assert.equal(warmRes.ready, true);
  assert.equal(cache.calls.getPackRecord.length, 0);
  assert.ok(elapsedMs < 500, `Expected <500ms warm path, got ${elapsedMs}ms`);
});

test('an unavailable index blocks readiness even when offline packs are already installed', async () => {
  const { entries, payloads } = await makeMockPacks(1);
  const markers = new Map();
  const storage = {
    getItem: key => markers.get(key) ?? null,
    setItem: (key, value) => markers.set(key, value),
    removeItem: key => markers.delete(key),
  };
  let indexAvailable = false;
  const loader = new AudioBundleLoader({
    packs: entries,
    cache: createMemoryPackCache(),
    fetchFn: async url => new Response(payloads.get(url.replace(/^\.\//, ''))),
    storage,
    serviceWorker: null,
    verifyIndex: async () => {
      if (!indexAvailable) throw new Error('missing index');
    },
  });

  await assert.rejects(() => loader.ensureReady(), /missing index/);
  assert.equal(markers.size, 0);
  indexAvailable = true;
  assert.equal((await loader.ensureReady()).downloadedPacks, 0);
  assert.equal(await loader.checkFastReady(), true);
  indexAvailable = false;
  assert.equal(await loader.checkFastReady(), false);
  await assert.rejects(() => loader.ensureReady(), /missing index/);
});

test('7. streaming ReadableStream emits incremental byte progress and rejects HTTP errors', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(1);
  const fullBytes = new Uint8Array(payloads.get(entries[0].url));
  const mid = Math.floor(fullBytes.length / 2);

  const cache = createMemoryPackCache();
  const fetchStreamFn = async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(fullBytes.slice(0, mid));
        controller.enqueue(fullBytes.slice(mid));
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  };

  const loader = new AudioBundleLoader({
    cache,
    fetchFn: fetchStreamFn,
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_stream',
    totalBytes,
    serviceWorker: createReadyServiceWorkerMock(),
  });

  const seenLoaded = [];
  const res = await loader.ensureReady({
    onProgress: (p) => {
      if (p.phase === 'downloading') seenLoaded.push(p.loadedBytes);
    },
  });

  assert.equal(res.ready, true);
  assert.ok(seenLoaded.includes(mid));
  assert.ok(seenLoaded.includes(fullBytes.length));

  // HTTP 404 check
  const loader404 = new AudioBundleLoader({
    cache: createMemoryPackCache(),
    fetchFn: async () => new Response('Not Found', { status: 404 }),
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_404',
    totalBytes,
    serviceWorker: createReadyServiceWorkerMock(),
  });

  await assert.rejects(
    () => loader404.ensureReady(),
    (err) => err instanceof AudioBundleError && err.code === 'HTTP_ERROR',
  );
});

test('8. stale SW with installing/waiting worker does not pass fast-path or gate until activated or fails on redundant', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(1);
  const cache = createMemoryPackCache(
    entries.map((e) => ({
      version: 'v1',
      packId: e.id,
      data: payloads.get(e.url).slice(0),
      sha256: e.sha256,
      byteLength: e.size,
      createdAt: 1,
    })),
  );
  const storageMap = new Map();
  const storage = {
    getItem: (k) => storageMap.get(k) ?? null,
    setItem: (k, v) => storageMap.set(k, v),
    removeItem: (k) => storageMap.delete(k),
  };
  storage.setItem('vietphonics_bundle_ready:v1:idx_sw', '1');

  function makeEventWorker(initialState) {
    const listeners = new Set();
    return {
      state: initialState,
      addEventListener(type, fn) {
        if (type === 'statechange') listeners.add(fn);
      },
      removeEventListener(type, fn) {
        if (type === 'statechange') listeners.delete(fn);
      },
      setState(next) {
        this.state = next;
        for (const fn of Array.from(listeners)) fn();
      },
    };
  }

  // Case A: stale controller/active + installing worker -> checkFastReady() MUST be false, redundant -> fails
  const redundantWorker = makeEventWorker('installing');
  const staleSwRedundant = {
    controller: { state: 'activated' },
    ready: Promise.resolve({ active: { state: 'activated' }, installing: redundantWorker }),
    async getRegistration() {
      return { active: { state: 'activated' }, installing: redundantWorker };
    },
  };

  const loaderRedundant = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Should not fetch');
    },
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_sw',
    totalBytes,
    serviceWorker: staleSwRedundant,
    storage,
    swTimeoutMs: 300,
  });

  assert.equal(await loaderRedundant.checkFastReady(), false);

  setTimeout(() => redundantWorker.setState('redundant'), 15);
  await assert.rejects(
    () => loaderRedundant.ensureReady(),
    (err) => err instanceof AudioBundleError && err.code === 'SERVICE_WORKER_ERROR',
  );

  // Case B: stale active + waiting worker that activates -> gate waits until activated then passes
  storage.setItem('vietphonics_bundle_ready:v1:idx_sw', '1');
  const waitingWorker = makeEventWorker('installed');
  const staleSwActivating = {
    controller: { state: 'activated' },
    ready: Promise.resolve({ active: { state: 'activated' }, waiting: waitingWorker }),
    async getRegistration() {
      return { active: { state: 'activated' }, waiting: waitingWorker };
    },
  };

  const loaderActivating = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Should not fetch');
    },
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_sw',
    totalBytes,
    serviceWorker: staleSwActivating,
    storage,
    swTimeoutMs: 500,
  });

  let resolved = false;
  const readyPromise = loaderActivating.ensureReady().then((res) => {
    resolved = true;
    return res;
  });

  await new Promise((r) => setTimeout(r, 20));
  assert.equal(resolved, false, 'Gate must NOT resolve while waiting worker is not yet activated');

  waitingWorker.setState('activated');
  const finalRes = await readyPromise;
  assert.equal(finalRes.ready, true);
  assert.equal(finalRes.swReady, true);
});

test('9. SW timeout and abort work cleanly during stalled registerServiceWorker or getRegistration', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(1);
  const cache = createMemoryPackCache(
    entries.map((e) => ({
      version: 'v1',
      packId: e.id,
      data: payloads.get(e.url).slice(0),
      sha256: e.sha256,
      byteLength: e.size,
      createdAt: 1,
    })),
  );

  // Case A: hanging registerServiceWorker hits swTimeoutMs
  const loaderHangingRegister = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Should not fetch');
    },
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_timeout',
    totalBytes,
    serviceWorker: {
      controller: null,
      ready: new Promise(() => {}),
      async getRegistration() {
        return undefined;
      },
    },
    registerServiceWorker: () => new Promise(() => {}),
    swTimeoutMs: 40,
  });

  await assert.rejects(
    () => loaderHangingRegister.ensureReady(),
    (err) => err instanceof AudioBundleError && err.code === 'SERVICE_WORKER_ERROR',
  );

  // Case B: aborting during pending getRegistration throws ABORTED, not SERVICE_WORKER_ERROR
  const controller = new AbortController();
  const loaderSlowGetReg = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Should not fetch');
    },
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_abort_getreg',
    totalBytes,
    serviceWorker: {
      controller: null,
      ready: new Promise(() => {}),
      getRegistration: () => new Promise(() => {}),
    },
    swTimeoutMs: 1000,
  });

  setTimeout(() => controller.abort(), 20);
  await assert.rejects(
    () => loaderSlowGetReg.ensureReady({ signal: controller.signal }),
    (err) => err instanceof AudioBundleError && err.code === 'ABORTED',
  );
});

test('10. AbortSignal prevents cache purge when pre-aborted and aborts after last cached digest when serviceWorker is null', async () => {
  const { entries, payloads, totalBytes } = await makeMockPacks(1);
  const cache = createMemoryPackCache(
    entries.map((e) => ({
      version: 'v1',
      packId: e.id,
      data: payloads.get(e.url).slice(0),
      sha256: e.sha256,
      byteLength: e.size,
      createdAt: 1,
    })),
  );

  // Case A: pre-aborted signal must not call init() or purgeObsoletePacks()
  const preAborted = new AbortController();
  preAborted.abort();
  const loaderPreAborted = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Should not fetch');
    },
    cryptoSubtle: webcrypto.subtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_preabort',
    totalBytes,
    serviceWorker: null,
  });

  await assert.rejects(
    () => loaderPreAborted.ensureReady({ signal: preAborted.signal }),
    (err) => err instanceof AudioBundleError && err.code === 'ABORTED',
  );
  assert.equal(cache.calls.init, 0);
  assert.equal(cache.calls.purge.length, 0);

  // Case B: aborted during last cached pack's digest when serviceWorker is null
  const duringDigest = new AbortController();
  const abortingSubtle = {
    async digest(alg, data) {
      const res = await webcrypto.subtle.digest(alg, data);
      duringDigest.abort();
      return res;
    },
  };

  const loaderDigestAbort = new AudioBundleLoader({
    cache,
    fetchFn: async () => {
      throw new Error('Should not fetch');
    },
    cryptoSubtle: abortingSubtle,
    baseUrl: './',
    packs: entries,
    packVersion: 'v1',
    indexHash: 'idx_digest_abort',
    totalBytes,
    serviceWorker: null,
  });

  await assert.rejects(
    () => loaderDigestAbort.ensureReady({ signal: duringDigest.signal }),
    (err) => err instanceof AudioBundleError && err.code === 'ABORTED',
  );
});
