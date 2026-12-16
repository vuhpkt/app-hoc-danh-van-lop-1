> **Danh sách việc hiện hành (2026-11-20):** [Kế hoạch tái cấu trúc nền tảng, Khay ghép vần & Font Mali](#kế-hoạch-tái-cấu-trúc-nền-tảng-khay-ghép-vần--font-mali). Các mục Phase A/B và đợt đơn giản hóa bên dưới lưu lại lịch sử trước đó.

# Danh Sách Nhiệm Vụ (Task List) - Thay Thế Âm Thanh Sang `vietsyllables.com`

> Xem [danh sách việc đơn giản hóa sau phản biện](#đơn-giản-hóa-toàn-bộ-mã-nguồn). Các việc Phase A/B bên dưới thuộc đợt chuyển đổi trước.

> **Kế hoạch tổng thể:** [tasks/plan.md](file:///d:/Workspace/web_apps/app_hoc_danh_van/tasks/plan.md)<br>
> **Đặc tả Preload Offline:** [docs/ideas/offline-audio-preload.md](file:///d:/Workspace/web_apps/app_hoc_danh_van/docs/ideas/offline-audio-preload.md)

---

## Phase A: Thay Thế Master Audio Sprite Lõi

### Task A1: Sửa `manifest.json`, xóa nguồn Zalo cũ & đồng bộ vào `raw-audio-backup/`
**Description:** Viết script `scripts/sync-vietsyllables-to-raw.js`: sửa 2 mục sai `text` trong `raw-audio/manifest.json` (`van__u_horn_p` $\to$ `"ứp"`, `van__ui_horn_i` $\to$ `"ươi"`), xóa toàn bộ file Zalo cũ trong `raw-audio/` và `raw-audio-backup/`, nạp các mẩu âm khớp từ `vietsyllables-audio/vb_northern_hn_female_nh/` (gồm `choè` $\to$ `tu__choe`, `ngang` $\to$ `thanh__ngang`, `á` $\to$ `van__a_breve`, `ớ` $\to$ `van__a_hat`, `yêu/yêm/yên/yêng` $\to$ `iêu/iêm/iên/iêng`, `yếp/yết/yếc` $\to$ `iếp/iết/iếc`) vào `raw-audio-backup/`, đồng thời xuất `raw-audio/pending-rimes.json` (~13 vần thực sự thiếu) và `src/core/audio/pendingKeys.ts` cho runtime.

**Acceptance criteria:**
- [x] `raw-audio-backup/` chỉ chứa đúng các file `.mp3` mới từ `vietsyllables-audio` (0 file Zalo cũ).
- [x] `van__u_horn_p` (`ứp`) và `van__ui_horn_i` (`ươi`) được ánh xạ đúng âm vị.
- [x] `raw-audio/manifest.json` khớp 100% file tồn tại trong `raw-audio-backup/`; các key chờ bổ sung nằm tách bạch trong `pending-rimes.json` & `pendingKeys.ts`.

**Verification:**
- [x] `node scripts/sync-vietsyllables-to-raw.js --dry-run` in báo cáo ánh xạ hợp lệ.
- [x] `node scripts/sync-vietsyllables-to-raw.js` hoàn tất exit code `0`, 100% file trong `manifest.json` tồn tại với `size > 0`.

**Dependencies:** None

**Files likely touched:**
- `scripts/sync-vietsyllables-to-raw.js`
- `raw-audio/manifest.json`
- `raw-audio/pending-rimes.json`
- `src/core/audio/pendingKeys.ts`

**Estimated scope:** Small (3-4 files)

---

### Task A2: Cập nhật Fail-Fast, WSOLA & Đóng gói Master Sprite `v5.0.0`
**Description:** Cập nhật [`scripts/master-audio-dataset.js`](file:///d:/Workspace/web_apps/app_hoc_danh_van/scripts/master-audio-dataset.js) và [`scripts/build-audio-sprite.js`](file:///d:/Workspace/web_apps/app_hoc_danh_van/scripts/build-audio-sprite.js):
- Bắt buộc **fail-fast (`process.exit(1)`)** nếu thiếu bất kỳ file nào trong `manifest.json` (không cảnh báo rồi dùng file cũ còn sót).
- Sửa regex bump `SPRITE_VERSION` để cập nhật mọi phiên bản hiện tại lên `'v5.0.0'`.
- Hiệu chỉnh sàn WSOLA và kiểm tra ngưỡng peak thực tế cho clip ngắn của `vietsyllables-audio`.
- Cập nhật [`scripts/audit-consonant-acoustics.js`](file:///d:/Workspace/web_apps/app_hoc_danh_van/scripts/audit-consonant-acoustics.js) để exit code `1` khi có clipping, cụt âm hoặc thiếu clip.

**Acceptance criteria:**
- [x] `npm run master:audio` tạo mới `public/audio/sprite-main.mp3`, `public/audio/sprite-main.webm`, `public/audio/audio-map.json` khớp 100% `raw-audio/manifest.json`.
- [x] `SPRITE_VERSION` trong `SpriteManager.ts` là `'v5.0.0'`.
- [x] `node scripts/audit-consonant-acoustics.js` đạt exit code `0` cho đủ 27 âm đầu.

**Verification:**
- [x] `npm run master:audio`
- [x] `node scripts/audit-consonant-acoustics.js`

**Dependencies:** Task A1

**Files likely touched:**
- `scripts/master-audio-dataset.js`
- `scripts/build-audio-sprite.js`
- `scripts/audit-consonant-acoustics.js`
- `public/audio/sprite-main.mp3`
- `public/audio/sprite-main.webm`
- `public/audio/audio-map.json`

**Estimated scope:** Medium (3 scripts + generated sprite)

---

### Task A3a: Bảo vệ Pending/Step-3 Im Lặng & Dọn Cache cũ trong Audio Engine
**Description:**
1. Cập nhật `generateSpellingFormula()` / `AudioSpritePlayer.ts` / `SpriteManager.ts` truyền metadata bước đánh vần (hoặc cờ `silentIfMissing`) để: (a) key nội bộ / `PENDING_KEYS` không bao giờ gọi `ZaloTtsClient`, và (b) **không** rơi xuống `playSyntheticTone()` beep 440Hz cho các vần đang chờ bổ sung hoặc bước 3 vần khép tắc ngoài sprite.
2. Cập nhật `LessonAudioSyncer.isWordAvailable()` kiểm tra **clip thực tế phát được** (trong `audioMap` hoặc cache/pack), không coi `resolveSpriteKey() !== null` là sẵn sàng.
3. Đổi `CACHE_PREFIX = 'v_synced_v5_'` trong `AudioCacheService.ts` kèm cơ chế xóa các key `v_synced_v4_*` cũ.

**Acceptance criteria:**
- [x] Chạm vần trong `PENDING_KEYS` không gọi Zalo API, không kêu beep 440Hz, giao diện hiển thị trạng thái chờ rõ ràng.
- [x] `LessonAudioSyncer.isWordAvailable()` trả `false` nếu clip thực sự vắng mặt trong `audioMap` (và kiểm tra kho âm tiết local).
- [x] Dữ liệu cache `v_synced_v4_*` cũ được thu hồi khỏi IndexedDB.

**Verification:**
- [x] Unit test cho pending-key guard, silent fallback, và `isWordAvailable`.

**Dependencies:** Task A2

**Files likely touched:**
- `src/core/parser/vietnamesePhonics.ts`
- `src/core/audio/SpriteManager.ts`
- `src/core/audio/AudioSpritePlayer.ts`
- `src/core/audio/LessonAudioSyncer.ts`
- `src/core/audio/AudioCacheService.ts`

**Estimated scope:** Medium (5 files)

---

### Task A3b: Cập nhật Nhãn UI (`Playground`, `AudioMasteringLab`) & Toàn Bộ Test Suite
**Description:** Cập nhật các chuỗi tham chiếu cũ (`225 clips`, `Zalo AI TTS`) trong `Playground.tsx` và `AudioMasteringLab.tsx`, cập nhật các bộ test phụ thuộc số lượng clip / danh sách pending (`sprite_integrity.test.js`, `audio_dataset_coverage.test.js`, `alphabet_board.test.js`, `phonics_5step.test.js`, `pedagogical_mastering.test.js`, `audio_pedagogy.test.js`).

**Acceptance criteria:**
- [x] `npm test` PASS 100% (không skip/relax assertion vô lý; kiểm chứng chính xác tập active keys và tập `PENDING_KEYS`).
- [x] `npm run build` PASS 0 lỗi TypeScript.

**Verification:**
- [x] `npm test`
- [x] `npm run build`

**Dependencies:** Task A3a

**Files likely touched:**
- `src/pages/Playground.tsx`
- `src/components/audio/AudioMasteringLab.tsx`
- `test/sprite_integrity.test.js`
- `test/audio_dataset_coverage.test.js`
- `test/alphabet_board.test.js`
- `test/phonics_5step.test.js`
- `test/pedagogical_mastering.test.js`
- `test/audio_pedagogy.test.js`

**Estimated scope:** Medium (UI labels + test files)

---

### Task A4: Thẩm âm trực tiếp Phase A trên trình duyệt
**Description:** Chạy `npm run dev` và nghe kiểm tra trực tiếp 4 bài đọc SGK, Bảng chữ cái (bao gồm `ă` = `"á"`, `â` = `"ớ"`), Khay ghép vần, và 8 mức tốc độ (`0.5x – 1.2x`).

**Acceptance criteria:**
- [ ] 27 âm đầu (`g/gh`, `ng/ngh`, `c/k/qu`), 6 dấu thanh, và 4 bài đọc SGK rõ ràng, không rè/cụt âm.

**Verification:**
- [ ] Nghe kiểm tra thủ công trên `npm run dev`.

**Dependencies:** Task A3b

**Estimated scope:** Small (Manual verification)

---

### ── Checkpoint A: Master Sprite Giọng Mới Hoạt Động Ổn Định ──
- [x] Master Sprite `v5.0.0` hoạt động trơn tru trên toàn bộ màn hình học
- [x] `npm test` và `npm run build` PASS 100%
- [ ] Người dùng duyệt chất lượng âm thanh Phase A (nghe trực tiếp 4 bài SGK & 8 mức tốc độ)

---

## Phase B: Kho 12.086 Âm Tiết Offline + App Shell PWA + Preload Gate

### Task B1: Đóng gói 28 ASCII Chunked Packs + Build-Time Manifest + Nguồn CI/Deploy
**Description:** Viết `scripts/pack-vietsyllables-bundle.js`:
- Đóng gói nguyên bản 12.086 MP3 (**76.593.953 bytes** = 73.05 MiB, zero re-encode) thành ~28 file đặt tên ASCII (`empty`, `dd`, `b`...) với URL có hash (`public/audio/packs/v1/pack_<ascii>.<hash>.bin`) và `public/audio/syllables-index.<hash>.json`.
- Sinh file nguồn `src/core/audio/generatedPackManifest.ts` (chứa đường dẫn index có hash, `version`, `totalBytes`, danh sách packs) để Vite build, `AudioBundleLoader` và Service Worker dùng chung 1 nguồn.
- Cập nhật `.gitignore` cho `vietsyllables-audio/` & `public/audio/packs/`. Cấu hình `.github/workflows/deploy.yml` và script prebuild của Vercel tải 28 packs + index từ **GitHub Release / R2** vào `public/audio/packs/` trước `npm run build` (fail ngay nếu thiếu packs).

**Acceptance criteria:**
- [x] Toàn bộ 12.086 slice trích từ `.bin` khớp byte-for-byte (SHA-256) với file gốc; 0 ký tự non-ASCII trong tên file public.
- [x] Build fail rõ ràng nếu thiếu packs trước khi đóng gói production.

**Verification:**
- [x] Chạy `node scripts/pack-vietsyllables-bundle.js` và script kiểm tra SHA-256 toàn bộ 12.086 entries.
- [x] Chạy `npm run build` xác nhận không thiếu manifest.

**Dependencies:** Checkpoint A

**Files likely touched:**
- `scripts/pack-vietsyllables-bundle.js`
- `src/core/audio/generatedPackManifest.ts`
- `.gitignore`
- `.github/workflows/deploy.yml` / `package.json`

**Estimated scope:** Medium (4 files)

---

### Task B2: Nâng cấp `AudioCacheService` (`DB_VERSION = 2`, `onblocked`, Dọn Pack Cũ)
**Description:** Nâng cấp [`AudioCacheService.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioCacheService.ts):
1. Tăng `DB_VERSION = 2` tạo object store `audio_packs`; xử lý `onblocked` và `db.onversionchange` (đóng kết nối mượt khi mở nhiều tab, báo lỗi rõ nếu tab khác đang khóa upgrade).
2. `savePack` chờ `tx.oncomplete` (xử lý `tx.onerror` / `tx.onabort`), không dùng `memoryFallback` cho Preload Gate, phân loại rõ `QuotaExceededError`.
3. Thêm hàm `purgeObsoletePacks(currentVersion)` xóa pack của phiên bản cũ **trước** khi tải bộ mới để không đòi hỏi gấp đôi dung lượng trống (~150 MiB).

**Acceptance criteria:**
- [x] User đang ở `DB_VERSION = 1` nâng cấp lên `v2` nhận store `audio_packs` tự động; nếu bị block tab khác có thông báo hướng dẫn thay vì treo vĩnh viễn.
- [x] Xóa hết pack version cũ trước khi ghi version mới; tổng dung lượng lưu trữ giữ ở mức ~73 MiB.

**Verification:**
- [x] Unit test kiểm tra migration `v1 -> v2`, `tx.oncomplete`/`onabort`, `QuotaExceededError`, và `purgeObsoletePacks`.

**Dependencies:** Task B1

**Files likely touched:**
- `src/core/audio/AudioCacheService.ts`
- `test/audio_cache_sync.test.js`

**Estimated scope:** Small (2 files)

---

### Task B3: Xây dựng `AudioBundleLoader` & Màn hình chờ bắt buộc (`AudioPreloadOverlay`)
**Description:** Tạo `src/core/audio/AudioBundleLoader.ts` và `src/components/shared/AudioPreloadOverlay.tsx` gắn vào `App.tsx`:
- Đọc danh sách pack từ `generatedPackManifest.ts` và fetch qua `import.meta.env.BASE_URL`.
- Verify `Content-Type` (từ chối `text/html` từ Vercel catch-all) + `byteLength` + `SHA-256` trước khi ghi vào IndexedDB.
- Hiển thị tiến trình theo đúng byte thực tế (`XX.X / 73.05 MiB` hoặc `76.59 MB` nhất quán đơn vị), tải song song 3–4 pack, hỗ trợ resume chỉ các pack thiếu/hỏng.
- Chỉ mở khóa vào app khi **CẢ** 28 packs trong IndexedDB **VÀ** Service Worker Offline Shell đã sẵn sàng; nút "Bắt đầu học" sau khi tải xong đồng thời unlock `AudioContext` cho iOS Safari.

**Acceptance criteria:**
- [x] Từ chối HTML fallback hoặc payload bị cắt cụt; resume đúng số pack còn thiếu.
- [x] Chặn vào app cho đến khi cả IndexedDB packs lẫn PWA App Shell sẵn sàng.
- [x] Lần mở lại tiếp theo khi đủ pack + đúng version vượt qua gate trong `< 500ms`.

**Verification:**
- [x] Unit test verify `BASE_URL`, reject `text/html`, reject sai SHA-256, logic resume, và unit hiển thị byte nhất quán.

**Dependencies:** Task B2

**Files likely touched:**
- `src/core/audio/AudioBundleLoader.ts`
- `src/components/shared/AudioPreloadOverlay.tsx`
- `src/App.tsx`
- `test/audio_bundle_loader.test.js`

**Estimated scope:** Medium (4 files)

---

### Task B4: Chuẩn hóa Dấu Cũ/Mới, LRU RAM Cap, DSP Vần Tắc & Local Lookup
**Description:**
1. Thêm hàm chuẩn hóa dấu cũ $\leftrightarrow$ mới (`hòa` $\leftrightarrow$ `hoà`, `thúy` $\leftrightarrow$ `thuý`...) khi tra cứu `syllables-index`.
2. Cập nhật `SpriteManager.preloadAudio()` đọc MP3 slice từ `audio_packs` (không lưu ngược WAV vào `audio_clips`), phân biệt `isClosedStopRhyme` trong `AudioDspProcessor` (giữ nhịp 220–250ms cho từ vần tắc `-p, -t, -c, -ch`), và giới hạn `dynamicBuffers` bằng **LRU cache (~100 clips)**.
3. Cập nhật `LessonAudioSyncer.ts` nhận biết từ thuộc 12.086 âm tiết và chỉ tăng `newlyDownloaded` khi nạp thành công.
4. **Áp dụng Cách 1:** Mọi tiếng hoàn chỉnh khi đọc trơn (`playFluentWord` / bước cuối đánh vần / cả câu) ưu tiên phát **MP3 gốc 44.1kHz** từ 28 packs; sau khi Phase B hoàn tất, tinh gọn `sprite-main` chỉ còn **âm đầu + vần + dấu thanh** (cập nhật `sprite_integrity.test.js` tương ứng); bước 3 vần khép tắc ngoài sprite im lặng sạch (không gọi Zalo / không kêu beep).

**Acceptance criteria:**
- [x] Đọc bài mới (cả dấu kiểu cũ & mới) phát 100% từ kho local packs, không gọi Zalo API, bước 3 từ vần tắc ngoài sprite im lặng sạch (không kêu beep).
- [x] `dynamicBuffers` bị giới hạn <= 100 clips trong RAM; từ vần tắc không bị kéo giãn 310ms.

**Verification:**
- [x] Unit test cho chuẩn hóa dấu, LRU eviction, DSP vần tắc, bước 3 im lặng, và `LessonAudioSyncer`.

**Dependencies:** Task B3

**Files likely touched:**
- `src/core/audio/SpriteManager.ts`
- `src/core/audio/AudioDspProcessor.ts`
- `src/core/audio/LessonAudioSyncer.ts`
- `test/local_syllables_lookup.test.js`

**Estimated scope:** Medium (4 files)

---

### Task B5: Tích hợp Service Worker PWA (Offline App Shell) & Kiểm thử Cold-Reload
**Description:** Cấu hình `vite-plugin-pwa` trong `vite.config.ts` precache App Shell (HTML/JS/CSS), `sprite-main.mp3`, `sprite-main.webm`, `audio-map.json` (khớp exact query `?v=${SPRITE_VERSION}` hoặc bỏ query string khi dùng revisioned precache) và `syllables-index.<hash>.json` (không precache 73 MiB `.bin` trong SW vì đã quản lý bằng IndexedDB). Cập nhật `index.html` / PWA manifest cho iPad/iOS ("Thêm vào Màn hình chính"). Kiểm thử cold-reload offline hoàn toàn trên `npm run preview`.

**Acceptance criteria:**
- [x] Tắt mạng hoàn toàn và bấm **Reload (F5)** trên `npm run preview` (cold load): app mở được, tải đủ sprite + index + packs từ local/SW (kiểm chứng Desktop Chrome Offline Reload qua DevTools MCP; nghe trực tiếp trên iPad/iOS thực tế chờ người dùng kiểm tra).
- [x] `npm test` và `npm run build` PASS 100%.

**Verification:**
- [x] `npm test`
- [x] `npm run build`
- [x] Offline Cold-Reload Test trên `npm run preview` (Chrome DevTools Offline emulation).

**Dependencies:** Task B4

**Files likely touched:**
- `package.json`
- `vite.config.ts`
- `index.html`
- `src/core/audio/SpriteManager.ts` (đồng bộ URL precache `?v=`)

**Estimated scope:** Medium (4 files)

---

### ── Checkpoint B: Hoàn Tất Hệ Thống Âm Thanh 12.086 Tiếng 100% Offline ──
- [x] Offline Cold-Reload hoạt động 100% (Desktop Chrome DevTools Offline)
- [x] `npm test` và `npm run build` PASS 100%
- [ ] Nghe thẩm âm & kiểm thử thực tế trên Mobile/iOS Safari (người dùng tự kiểm tra âm thanh)

---

# Đơn giản hóa toàn bộ mã nguồn

Trạng thái **đã triển khai trong workspace**. Phần cuối ghi kết quả kiểm tra và các việc còn cần xác minh ở môi trường phát hành.

## 1. Ghi đường cơ sở và xác nhận điểm vào

Ghi luồng người dùng hiện có và phạm vi thật của mỗi màn hình. Rà các tệp nhập gián tiếp trước khi đưa mã vào danh sách dọn.

- [ ] Ghi kết quả đọc trơn, đánh vần, đổi tốc độ, dừng, nạp bài và mở lại bài, bảng chữ cái, 11 âm ghép và lần mở ngoại tuyến.
- [ ] Lập danh sách giữ, gộp và bỏ theo điểm gọi thực tế. Tách màn học đang dùng, cụm `Playground` và các component thử âm, khay ghép vần, các script phát hành và script nghiên cứu. Đánh dấu mục còn cần nhóm quyết định.
- [ ] Ghi mốc phát bài lưu từ OCR và bài có tiếng ngoài kho kể cả khi đã có clip cũ. Ghi trình tự đánh vần, cao độ, âm lượng, ngắt nghỉ và hành vi khi đổi tốc độ, dừng hoặc bấm lại nhanh.

- **Kiểm tra** · Chạy `npm test` và `npm run build` nếu môi trường hỗ trợ. Mở bản hiện tại trên trình duyệt và ghi các lỗi có từ trước.
- **Phụ thuộc** · Không.
- **Phạm vi** · Nhỏ, chủ yếu đọc `src/App.tsx`, hai trang chính và test.

## 2. Thử định dạng và đối chiếu mẫu đọc

Thử một tệp và một số ít gói đồng dạng trong thư mục tạm. Dùng 28 gói làm đường cơ sở và tiếp tục gọn mã bằng dữ liệu đã kiểm chứng trong khi đánh giá đổi định dạng.

- [ ] Đối chiếu đủ 12.086 tiếng, 177 khóa đang phát và 13 khóa thiếu. Giải mã từng kiểu mẫu từ kho thử. Đối chiếu thời lượng và đỉnh PCM với kiểm thử mastering, nghe đối chứng từ Sprite. Chuẩn bị mẫu đã xử lý trong cùng kho khi MP3 gốc hụt ngưỡng hoặc nghe sai trong chuỗi.
- [ ] So thời gian cài, độ trễ âm đầu, RAM và dung lượng lưu cao nhất, dữ liệu tải lại khi có lỗi và số bước vận hành. Kiểm tra trên đích phục vụ thật và trên máy thi. Với bài dài 1.500 ký tự, so cách giải mã sắp dùng từng đoạn với cách chuẩn bị cả bài.
- [ ] Trước khi chuyển điểm vào đầu tiên, bảo đảm app thử nghiệm build sạch với chỉ mục và artifact đã xác minh. Nếu bố cục khác, đưa việc chuẩn bị artifact mới vào nguồn tải của CI/host trước. Dùng URL theo phiên bản và giữ đường lấy artifact cũ để đối chiếu.

- **Kiểm tra** · So lát byte với tệp MP3 đi vào đóng gói và kiểm tra chỉ mục sai phiên bản hoặc sai khoảng byte. Nghe `trờ`, `ương`, `huyền`, `trương`, `trường`, `hóc`, `học`, các mẫu ngắn như `óc`, `ích` và các bí danh `k`, `ă`, `â`. Dùng bài kiểm tra hiện có làm chuẩn so.
- **Phụ thuộc** · 1.
- **Phạm vi** · Vừa, script đóng gói, chỉ mục thử và kiểm tra dữ liệu.

### Mốc 1

- [ ] Xác nhận dữ liệu dùng để hợp nhất đường phát và bộ mẫu đã đạt đối chiếu. Nếu số đo hoặc cách nâng cấp chưa đạt, tiếp tục theo bố cục đã có. Chốt việc đổi số gói ở mục 8 bằng kết quả thực tế.

## 3. Chuyển luồng đọc trơn sang kho chung

Kết nối kho với luồng đọc trơn và giữ các nút điều khiển đã có. Gộp dần mã tải và phát cũ khi các điểm vào đã chuyển.

- [ ] Đọc bài mẫu và bài dán, giữ dấu câu và tô sáng đúng vị trí kể cả khi tiếng lặp.
- [ ] Chỉ lượt phát đang hoạt động được phát tiếng, đổi vị trí tô sáng hoặc báo kết thúc. Kiểm tra dừng, bấm lại cùng tiếng, đổi bài và đổi chế độ khi lượt cũ đang tải hoặc giải mã.

- **Kiểm tra** · Unit test tra mục và phát tuần tự. Thử một bài mẫu, một bài nhiều dòng tự nhập và thao tác dừng giữa câu.
- **Phụ thuộc** · 2.
- **Phạm vi** · Vừa, bộ tra và phát trong `src/core/audio/` cùng trang Bé Đọc.

## 4. Chuyển đánh vần và bảng chữ cái

Dùng cùng bộ tra cho các bước đánh vần, thẻ trong bảng chữ cái và âm ghép. Giữ các ánh xạ phát âm có chủ đích.

- [ ] Từ, từng thẻ và cả bài đánh vần giữ thứ tự, vị trí tô sáng, ngắt nghỉ và tám mức tốc độ. Kiểm tra đổi tốc độ giữa bài và chuyển màn hình khi đang phát.
- [ ] Giữ cách đọc `trường`, `học`, `k`, `hòa/hoà`, `qu` và `gi`. Tách tiếng `hoc` đứng độc lập khỏi bước trung gian của `học`. Kiểm tra bước im lặng, khóa chờ mẫu, tiếng ngoài kho và lỗi dữ liệu qua các ca riêng.

- **Kiểm tra** · Chạy nhóm test tokenizer, ngữ âm, tra âm, tốc độ và bảng chữ cái. Mở từng bước bằng UI, đổi tốc độ rồi bấm dừng.
- **Phụ thuộc** · 3.
- **Phạm vi** · Vừa, bộ điều phối, hai trang học và thẻ ngữ âm. Nếu cần tách, chuyển Bé Đọc trước và Bảng Chữ Cái sau.

### Mốc 2

- [ ] Cả hai màn hình công khai phát qua kho chung. Trình phát vượt qua kiểm tra âm học, nghe đối chiếu và thao tác, kể cả lần nhấn phát đầu tiên trong bản mở lại ngoại tuyến. Chỉ gỡ tài nguyên Sprite và test gắn với định dạng cũ khi các test hành vi tương ứng đã chạy qua kho chung.

## 5. Bỏ OCR và gọn luồng nhập bài

Giữ trường tiêu đề, văn bản, bài gợi ý và lưu bài. Dọn nút quét ảnh, các tệp nhận dạng, kiểu dữ liệu và phụ thuộc OCR theo cây import.

- [ ] Màn phụ huynh chỉ có luồng nhập hoặc dán văn bản hiện dùng. Mở được bài đã lưu bằng schema và khóa hiện tại. Thử một bài từng lưu từ OCR vượt giới hạn tiêu đề hoặc văn bản của ô nhập mới.
- [ ] Khóa phụ thuộc và bundle sản xuất không còn Tesseract. API ảnh trong tương lai nhận kết quả tại cùng điểm nhập bài sau khi có hợp đồng.

- **Kiểm tra** · Nhập bài, kiểm tra giới hạn độ dài và xuống dòng, tải lại, mở bài đã lưu và build thành công.
- **Phụ thuộc** · 1. Có thể làm độc lập với 2–4.
- **Phạm vi** · Tách việc sửa modal và việc dọn import, phụ thuộc, tệp hỗ trợ.

## 6. Bỏ Zalo và vai trò của bộ đồng bộ cũ

Gỡ nhánh tổng hợp giọng qua mạng và nút chuẩn bị giọng từng bài. Giữ trạng thái cần thiết cho tiếng ngoài kho.

- [ ] Luồng học chạy với kho VietSyllables. Tiếng thiếu mẫu vẫn có chữ và công thức, bộ phát chuyển sang bước hoặc tiếng sau. Kiểm tra tiếng ngoài kho từng có clip Zalo lưu cục bộ và tiếng chưa từng có clip.
- [ ] Dọn client, biến cấu hình, script tạo bằng TTS và test của nhánh bị bỏ sau khi rà điểm gọi.

- **Kiểm tra** · Dán bài có một tiếng ngoài kho nằm giữa hai tiếng có âm. Kiểm tra app tiếp tục phát và không gọi dịch vụ bên ngoài.
- **Phụ thuộc** · 3, 4.
- **Phạm vi** · Tách UI/mã điều phối và dọn dữ liệu/script cũ.

## 7. Thu gọn trình phát và mã giao diện

Gộp xử lý dừng, chuyển bước và trạng thái bài trùng nhau. Giữ phần WSOLA và hiệu ứng đang còn điểm dùng. Dọn mã thử nghiệm và lớp chuyển tiếp khi đã xác nhận không phục vụ phạm vi duyệt.

- [ ] Một nguồn trạng thái bài và một đường phát cho mọi điểm vào. Rà `Playground`, `AudioMasteringLab`, `TextReader`, `PhonicsPlayer` theo cây import và chức năng thực sự cần giữ. Khay ghép vần và thẻ vần chờ xác nhận phạm vi.
- [ ] Gộp lớp chuyển tiếp hoặc kiểu dữ liệu ngữ âm trùng khi test chứng minh giữ đúng công thức. Giữ điều khiển đang dùng, kiểm tra âm học và dọn tập lệnh thử nghiệm lệ thuộc nhánh đã bỏ.
- [ ] Rà nút làm mới kho âm. Nếu cần giữ chức năng sửa kho, dùng lại đường tải và thử lại đã có, bảo vệ kho đang đọc được.

- **Kiểm tra** · Chạy test ngữ âm, trình phát và tốc độ. Kiểm tra giao diện hai màn hình trên trình duyệt.
- **Phụ thuộc** · 4, 5, 6.
- **Phạm vi** · Tách từng cụm giao diện, ngữ âm, bộ phát và DSP. Review khi mỗi cụm đã chạy.

### Mốc 3

- [ ] Luồng nhập bài và hai màn hình học hoạt động. Danh mục còn lại chỉ chứa những gì bản app và quy trình dữ liệu thực sự dùng.

## 8. Kiểm chứng chuyển phiên bản và quyết định cách đóng gói

Hoàn tất thử nghiệm cho ứng viên phát hành, kể cả thay đổi chỉ mục hoặc thêm mẫu đã xử lý mà vẫn dùng bố cục hiện có. Chỉ đổi số gói nếu số đo ở mục 2 và kết quả nâng cấp chỉ ra lợi ích. Đưa các yêu cầu này lên trước lần chuyển dữ liệu hoặc bật bản mới cho người dùng.

- [ ] Dữ liệu và chỉ mục cùng phiên bản được xác minh, ghi xong và có thể mở cùng giao diện ngoại tuyến trước khi đánh dấu sẵn sàng. Thử chỉ mục thiếu, nhầm phiên bản, khoảng byte sai và tệp âm thanh bị thay.
- [ ] Cài kho cũ, mở hai tab, bắt đầu cập nhật rồi ngắt mạng hoặc gây lỗi dung lượng. Mở lại bản cũ và phát được. Sau khi thử lại thành công, reload ngoại tuyến với bản mới, phát được và mở đúng bài đã lưu. Thử thu hồi kho cũ khi không còn tab dùng và thử quay lại cặp giao diện–dữ liệu cũ trong môi trường thử.
- [ ] Chốt một quy trình đóng gói, phân phối và kiểm tra. Màn tải đủ kho hiện là hành vi cơ sở. Đưa thay đổi lớn về điều kiện vào học hoặc kho lõi riêng thành quyết định sản phẩm nếu phép đo cho thấy cần thiết.

- **Kiểm tra** · Build từ checkout sạch có nguồn artifact được cấu hình. Thử cài mới, nâng cấp, phản hồi HTTP và mất mạng trên bản ứng viên triển khai, dùng máy thi để xác nhận phương án đóng gói mới.
- **Phụ thuộc** · Bắt đầu từ 2, chạy song song với 3–7. Thực hiện các ca hoàn chỉnh sau 7 và đạt trước khi phát hành.
- **Phạm vi** · Tách phần sống còn của nâng cấp ngoại tuyến khỏi phần tùy chọn đổi số gói và dọn các quy trình phát hành.

## 9. Nghiệm thu và cập nhật mô tả kỹ thuật

Rà diff, tệp sinh ra, test và tài liệu đang được dùng. Đối chiếu mô tả với mã sau cùng.

- [ ] Chạy toàn bộ kiểm thử còn áp dụng và build. Ghi kết quả rà theo nhóm giao diện, ngữ âm, phát, kho, build. Liệt kê phần được giữ, chỗ đã gộp và phụ thuộc hoặc lệnh được bỏ. Chuyển test theo từng hạng mục khi điểm vào thay đổi.
- [ ] Minh họa được luồng một kho MP3, một chỉ mục, một bộ phát bằng tiếng `trường`. README và mô tả kiến trúc khớp bản build. Đưa tài liệu chung khảo về cùng phiên bản nếu nhóm muốn dùng làm bản ôn thi.

- **Kiểm tra** · Chạy `npm test`, `npm run build`, kiểm tra trình duyệt và báo rõ môi trường còn thiếu.
- **Phụ thuộc** · 8.
- **Phạm vi** · Vừa, kiểm thử, README và mục kiến trúc liên quan.

## Kết quả triển khai

- Đã gỡ Zalo TTS, OCR và màn thử nội bộ không có điểm vào công khai. Mã khay ghép vần và thẻ vần còn trong kho mã và dùng được với trình phát chung nếu nối lại vào giao diện.
- Bản build hiện dùng một chỉ mục và 28 gói VietSyllables, tổng 76.593.953 byte. 177 khóa đánh vần tra trực tiếp vào dữ liệu đó. 13 khóa đang chờ mẫu.
- Chrome qua kiểm tra cài mới và đánh vần tiếng `trường` sau khi mở lại khi ngắt mạng. `npm test` đạt 107 ca, gồm độ phủ 177 khóa và giải mã trực tiếp từ gói. `npm run build` thành công. Cả 12.086 đoạn MP3 trong gói có SHA-256 trùng tệp nguồn.
- Còn cần thử nâng cấp qua đúng bản đang phục vụ ở đích phát hành, ngắt tải và thử thiếu dung lượng khi còn tab cũ, cùng kiểm tra Safari hoặc thiết bị dùng tại chung khảo. Kết quả Chrome hiện tại thuộc bản preview cục bộ.


---

# Kế hoạch tái cấu trúc nền tảng, Khay ghép vần & Font Mali

> **Nhánh triển khai:** `chore/restructure-foundation-and-phonics-ui`

## Phase 1: Làm Sạch Working Tree & Tách Hồ Sơ KHKT
- [x] **Task 1:** Tạo nhánh `chore/restructure-foundation-and-phonics-ui`, chuyển toàn bộ tài liệu KHKT sang `khkt-docs/`, dọn rác tạm (`~$*`, `__pycache__/`, file âm thanh lẻ), cập nhật `.gitignore` và gỡ tracking `*.tsbuildinfo`.
- [x] **Task 2:** Gỡ `raw-audio/*.mp3` (giữ `manifest.json` & `pending-rimes.json`), `public/audio/sprite-main.*`, `audio-map.json`, `core_audio_modules.md`, `docs/cong_nghe_va_thuat_toan_noi_bat.md`, 4 script mastering cũ, thư mục rỗng (`src/core/ocr/`, `src/components/audio/`) và lệnh chết trong `package.json`.

### Checkpoint 1
- [x] Working tree sạch, `npm test` (107/107) & `npm run build` PASS.

## Phase 2: Chuẩn Hóa Context Rules File & Đồng Bộ Docs/ADRs
- [x] **Task 3:** Tạo `AGENTS.md` ở root (< 120 dòng) và cập nhật `tasks/plan.md`, `tasks/todo.md`.
- [x] **Task 4:** Viết `ADR-006` (kho 28 gói VietSyllables thống nhất) & `ADR-007` (bỏ OCR, ưu tiên văn bản) và cập nhật trạng thái `ADR-001`, `ADR-002`, `ADR-003`.
- [x] **Task 5:** Cập nhật `SPEC.md` (v3.0.0), sửa broken link & sơ đồ `docs/architecture.md`, gắn banner ngữ cảnh cho `docs/bao_cao_giai_phap_cong_nghe.md` & `danh_muc_am_thanh_lop_1.md`.

### Checkpoint 2
- [x] Context & tài liệu đồng bộ một nguồn sự thật.

## Phase 3: Nối Lại Thẻ Vần (`RimeCard`) & Khay Ghép Vần (`SoundBlendingTray`)
- [x] **Task 6:** Nối tab `Bảng Vần` (`RimeCard` theo 4 họ vần) vào `AlphabetLearningPage.tsx` (TDD: thêm test trước, giữ UI contract, `min-h-[48px]`, `onError` ở `LessonPlayer.playBlend`).
- [x] **Task 7:** Nối tab `Khay Ghép Vần` (`SoundBlendingTray`) vào `AlphabetLearningPage.tsx` (giữ top nav 2 nút ở `App.tsx`, thêm test tích hợp và cập nhật `README.md`).

### Checkpoint 3
- [x] `Bảng Chữ Cái` có đủ 4 tab hoạt động, `npm test` & `npm run build` PASS.

## Phase 4: Nâng Cấp Font Chữ Sang `Mali` (Self-Hosted Offline)
- [x] **Task 8:** Cài `@fontsource/mali` (chỉ bộ `vietnamese` + `latin`, weights `400/500/600/700`), cập nhật `src/main.tsx`, `src/index.css`, `tailwind.config.js`, đảm bảo `dist/sw.js` precache đủ `.woff2`.
- [x] **Task 9:** Kiểm thử trình duyệt & Offline Cold-Reload trên `npm run preview`, hoàn thiện cập nhật `tasks/todo.md`.

### Checkpoint 4
- [x] Đợt tái cấu trúc hoàn tất sạch sẽ, sẵn sàng phát triển tiếp & chuẩn bị demo KHKT.

### Kết quả kiểm chứng (2026-11-20)
- `npm test`: **111/111 PASS** (0 fail, 0 skipped).
- `npm run build`: **PASS** (`tsc -b && vite build`, `dist/sw.js` precache 16 entries / `1605.41 KiB`, gồm đủ 8 tệp `mali-{vietnamese,latin}-{400,500,600,700}-normal-*.woff2`).
- `node scripts/verify-vietsyllables-packs.js`: **PASS** (28 gói, `76.593.953 bytes`, `12.086` âm tiết).
- Chrome DevTools trên `npm run preview -- --port 4173`: Preload gate hoàn tất 100% (`73.05 / 73.05 MiB`, `Offline Shell sẵn sàng`), kiểm chứng font `Mali` hiển thị đúng trên cả `Bé Đọc` (kèm `PhonicsBadgeModal`) và 4 tab của `Bảng Chữ Cái` (`29 Chữ Cái`, `11 Âm Ghép`, `Bảng Vần`, `Khay Ghép Vần`), không gọi CDN ngoài, 0 lỗi console, và **Offline Cold-Reload** mở app + phát mượt khi ngắt mạng.

## Phase 5: Kế Hoạch Cũ Chưa Chốt Sổ *(Backlog Chuẩn Bị Demo KHKT & Phát Hành)*
- [ ] **Task 10 (Phase A/B & Mục 8 cũ):** Thẩm âm thực tế & kiểm thử đầy đủ trên **Mobile / iOS Safari / máy demo KHKT** (27 âm đầu, 6 dấu thanh, 4 bài SGK, 8 mức tốc độ `0.5x–1.2x`, `Bảng Vần`, `Khay Ghép Vần`); đánh giá thực tế 10 mẫu ngắn nhạy cảm (`óc`, `ích`...).
- [ ] **Task 11 (Mục 8 cũ):** Kiểm chứng phát hành & nâng cấp ngoại tuyến trên **host thật (GitHub Pages / Vercel)**: build từ checkout sạch có `AUDIO_PACKS_ARCHIVE_URL` / GitHub Release, thử nâng cấp khi mở 2 tab, ngắt mạng giữa chừng, mô phỏng `QuotaExceededError`, và diễn tập rollback.
- [ ] **Task 12 (Backlog chủ động hoãn):** Bổ sung **13 khóa đánh vần còn thiếu** (`pendingKeys.ts` / `raw-audio/pending-rimes.json`) và xử lý **10 mẫu âm ngắn nhạy cảm** nếu Task 10 cho thấy cần cải thiện.

## Phase 6: Đọc Nối Tiếp Từ Vị Trí Từ Đang Chọn & Tự Động Cập Nhật Service Worker
- [x] **Task 13:** Bổ sung Phase 6 vào `tasks/plan.md` và `tasks/todo.md`.
- [x] **Task 14:** Cấu hình Service Worker tự kích hoạt bản mới (`registerType: 'autoUpdate'`, `skipWaiting`, `clients.claim()`, `controllerchange` reload trong `src/main.tsx`), kèm test trong `test/kid_ui_minimalist.test.js`.
- [x] **Task 15:** Hỗ trợ đọc nối tiếp từ vị trí từ vừa chọn / vừa tạm dừng ở cả 2 chế độ (`spelling` & `fluent`) qua `LessonPlayer.resolveNextResumeIndex`, `startIndex` trong `playLesson` và `resumeWordIdx` trong `KidLearningPage.tsx`, kèm tests trong `test/kid_screen_sync.test.js`.
- [x] **Task 16:** Khởi động lại bản preview trên cổng `4173`, kiểm thử trực tiếp và cập nhật checklist tương tác cho người dùng.

## Phase 7: Tối Giản Trực Quan Đánh Vần Chuẩn SGK Kết Nối Tri Thức & Sửa Tiếng Click Modal
- [x] **Task 17:** Tạo helper thuần `src/core/parser/toneDisplay.ts` (`resolveToneFromStepLabel`, `getToneAriaLabel`, `getToneGlyphForStep`) và component SVG `src/components/kid/ToneMarkGlyph.tsx`, kèm test TDD `test/tone_mark_glyph.test.js`.
- [x] **Task 18:** Bỏ nhãn nhỏ (`âm đầu`, `vần`, `tiếng`, `từ đọc`) và thay bước dấu bằng `ToneMarkGlyph` trên `PhonicsKaraokeStage.tsx`; đồng bộ tooltip `WordBubble.tsx` qua `KidReaderBoard.tsx` và `KidLearningPage.tsx`.
- [x] **Task 19:** Gỡ hộp giải thích quy tắc và toàn bộ tiếng tích (`playClickSound`) trong `PhonicsBadgeModal.tsx`, giữ 3 ô pastel (`Âm đầu`, `Vần`, `Thanh`), hiển thị `—` khi khuyết âm đầu/thanh ngang và dùng `ToneMarkGlyph` cho dấu thanh.
- [x] **Task 20:** Chạy đầy đủ `npm test`, `npm run build` và kiểm tra trực tiếp trên `vite preview` cổng `4173`.
