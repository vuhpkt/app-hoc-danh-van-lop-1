# Project Rules: Học Đánh Vần Tiếng Việt Lớp 1

Ứng dụng Web/PWA hỗ trợ trẻ lớp 1 (SGK *Kết Nối Tri Thức*) luyện đọc trơn, đánh vần và học chữ cái/âm vần 100% offline.

## Tech Stack
- **Frontend:** React 18.3, TypeScript 5.7 (`strict`, `noUnusedLocals`, `noUnusedParameters`), Vite 6.1, Tailwind CSS 3.4, `lucide-react`
- **PWA & Offline:** `vite-plugin-pwa` (`injectManifest` tại `src/sw.ts`), Workbox (`workbox-precaching`, `workbox-routing`), IndexedDB v2 (`audio_packs`)
- **Audio:** Web Audio API + WSOLA 2.0 thuần TypeScript (`0.5x–1.2x`), 28 gói VietSyllables MP3 gốc (12.086 tiếng, 76.593.953 bytes) + 1 chỉ mục (`syllables-index.<hash>.json`)
- **Typography:** Font `Mali` self-hosted offline (`.woff2`, weights `400/500/600/700`)

## Commands
- Cài dependencies & kiểm tra/tải kho âm: `npm ci` → `node scripts/ensure-audio-packs.js` (Node.js ≥ 22.18)
- Dev server: `npm run dev`
- Unit & integration tests: `npm test` (`node --experimental-strip-types --test test/*.test.js`)
- Typecheck & production build: `npm run build` (`tsc -b && vite build`)
- Preview bản build & Service Worker: `npm run preview`
- Kiểm tra toàn vẹn 28 gói âm: `node scripts/verify-vietsyllables-packs.js`

## Source of Truth
- Kiến trúc & luồng chạy hiện hành: `README.md`, `SPEC.md` (v3.0.0), `docs/architecture.md`
- Quyết định kiến trúc hiện hành: `docs/decisions/ADR-004`..`ADR-007` (`ADR-001`..`003` chỉ còn giá trị lịch sử)

## Project Map
- `src/App.tsx` — App shell, `AudioPreloadOverlay` gate, thanh điều hướng 2 nút (`Bé Đọc` | `Bảng Chữ Cái`)
- `src/pages/KidLearningPage.tsx` — Màn hình đọc bài, karaoke 5 bước, modal phụ huynh nhập văn bản (`ParentLessonModal.tsx`)
- `src/pages/AlphabetLearningPage.tsx` — 4 tab con: `29 Chữ Cái`, `11 Âm Ghép`, `Bảng Vần` (`RimeCard`), `Khay Ghép Vần` (`SoundBlendingTray`)
- `src/core/parser/` — Pure functions tách dòng thơ/dấu câu và phân rã ngữ âm 5 bước (`vietnamesePhonics.ts`, `vietnameseRules.ts`)
- `src/core/audio/` — `LessonPlayer.ts`, `AudioLibrary.ts`, `AudioBundleLoader.ts`, `AudioCacheService.ts`, `AudioDspProcessor.ts`, `WebAudioEngine.ts`, `componentSyllables.ts`, `pendingKeys.ts`

## Code Conventions
- Dùng **named exports** cho components, classes và utilities (trừ export default ở `App.tsx` cho `main.tsx`).
- Mọi hàm phân tích ngữ âm trong `src/core/parser/` phải là **pure functions**.
- Dùng duy nhất 1 `AudioContext` qua `WebAudioEngine`; khi bấm Dừng hoặc chuyển màn hình/tab phải gọi `LessonPlayer.stop()`.
- UI trẻ em tuân thủ Fitts's Law (`>= 48px` cho nút tương tác) và bảng màu Montessori giấy ngà `#FAF8F5`.
- Giữ đúng UI contract trong `test/alphabet_board.test.js`: không đưa chuỗi `'vowel'`, `'consonant'` hoặc `/{soundLabel}/` vào `AlphabetLearningPage.tsx` / `LetterCard.tsx`.

## Boundaries
- **Always:** Chạy `npm test` và `npm run build` trước khi commit; giữ đồng bộ `raw-audio/manifest.json`, `raw-audio/pending-rimes.json` và `src/core/audio/pendingKeys.ts`; giữ mọi font/audio hoạt động 100% offline (không gọi CDN ngoài).
- **Ask first:** Thay đổi bố cục đóng gói 28 gói VietSyllables, thêm thư viện npm nặng, hoặc bật lại luồng OCR/backend.
- **Never:** Dùng Web Speech API (`window.speechSynthesis`), khôi phục Zalo TTS hoặc `tesseract.js` mà chưa có spec; commit `khkt-docs/`, `.env`, `*.tsbuildinfo`; xóa các file ADR cũ.
