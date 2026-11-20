# SPEC-01: Ứng Dụng Học Đọc & Đánh Vần Tiếng Việt Lớp 1 (Kết Nối Tri Thức)

> **Trạng thái:** ACTIVE BASELINE (Đồng bộ với kiến trúc hợp nhất)  
> **Phiên bản:** 3.0.0  
> **Ngày cập nhật:** 2026-11-20  
> **Chuẩn sư phạm:** SGK Tiếng Việt 1 - Bộ "Kết Nối Tri Thức Với Cuộc Sống"  
> **Mục tiêu triển khai:** Ứng dụng Web/PWA chạy 100% offline sau lần tải kho âm đầu tiên; hỗ trợ trẻ luyện đọc trơn, đánh vần và học chữ cái/âm ghép/vần trên máy tính bảng, điện thoại và máy tính.

---

## 1. Objective (Mục Tiêu & Bối Cảnh)

### 1.1 Bối Cảnh & Vấn Đề Giải Quyết
- Trẻ lớp 1 (6 tuổi) cần luyện đọc trơn và đánh vần bài tập đọc theo đúng quy tắc sư phạm (bao gồm quy tắc vần khép tắc $p, t, c, ch$, đọc theo âm `"bờ"`, `"cờ"`, `"k"` đọc `"ca"`).
- Kiến trúc hợp nhất hiện tại giải quyết triệt để các hạn chế của phiên bản v2 trước đây:
  1. **Thay thế kiến trúc 2 tầng cũ (Master Sprite + Zalo TTS online) bằng 1 kho VietSyllables duy nhất (28 gói, 12.086 âm tiết):** Không còn phụ thuộc mạng hay API TTS bên thứ ba khi phụ huynh nhập bài mới.
  2. **Loại bỏ nhánh OCR nặng (`tesseract.js`):** Giữ luồng nạp bài tối giản bằng dán/nhập văn bản trực tiếp (vẫn mở lại được bài OCR đã lưu trước đó trong `localStorage`).
  3. **Mở rộng học liệu trong `Bảng Chữ Cái`:** Đầy đủ `29 Chữ Cái`, `11 Âm Ghép`, `Bảng Vần` (`RimeCard`) và `Khay Ghép Vần` (`SoundBlendingTray`) dùng chung một bộ phát `LessonPlayer`.
  4. **Typography thân thiện lớp 1:** Sử dụng font `Mali` self-hosted offline (chữ `a`, `g` một tầng, dấu tiếng Việt chồng tầng rõ ràng).

### 1.2 Giải Pháp Cốt Lõi
1. **Kho âm thanh 28 gói VietSyllables offline-first ([ADR-006](./docs/decisions/ADR-006-unified-offline-vietsyllables-audio-library.md)):**
   - 12.086 tệp MP3 gốc 44.1kHz (76.593.953 bytes, không re-encode) đóng gói vào 28 tệp `.bin` theo chữ cái đầu + 1 chỉ mục `syllables-index.<hash>.json`.
   - `AudioBundleLoader` + `AudioCacheService` (IndexedDB v2 `audio_packs`) + Service Worker (`src/sw.ts`) kiểm tra `Content-Type`, `byteLength`, `SHA-256` trước khi mở khóa vào app qua `AudioPreloadOverlay`.
   - 177 khóa thành phần hoạt động (`componentSyllables.ts`), hỗ trợ chuẩn hóa dấu kiểu cũ/mới (`vietnameseToneNormalize.ts`). 13 khóa chờ mẫu (`pendingKeys.ts`) được đánh dấu rõ trên UI và bỏ qua im lặng khi phát.
2. **Động cơ ngữ âm thuần khiết ([ADR-004](./docs/decisions/ADR-004-vietnamese-phonics-deterministic-parser.md)):**
   - `tokenizeVietnameseText` bảo toàn ngắt dòng thơ `\n`, tách dấu câu độc lập.
   - `decomposeVietnameseWord` & `generateSpellingFormula` phân rã chuẩn 5 bước.
3. **WSOLA 2.0 Runtime 8 mức tốc độ & Web Audio (`LessonPlayer` + `AudioDspProcessor`):**
   - Kéo giãn thời lượng bảo toàn cao độ thuần TypeScript theo 8 mức kiểu YouTube (`0.5x` đến `1.2x`, mặc định `1.0x`), bộ đệm giải mã hữu hạn (100 clips) và dừng dứt khoát qua `AbortController`.
4. **Giao diện Montessori tối giản ([ADR-005](./docs/decisions/ADR-005-montessori-minimalist-ui-design.md), [ADR-007](./docs/decisions/ADR-007-text-first-lesson-input-and-ocr-removal.md)):**
   - Thanh điều hướng trên cùng gọn 2 nút (`Bé Đọc` | `Bảng Chữ Cái`).
   - Nền giấy ngà `#FAF8F5`, nút chạm `>= 48px` (Fitts's Law), font `Mali` self-hosted `.woff2`.

---

## 2. Capability Map (Bản Đồ Năng Lực Hệ Thống)

```
┌────────────────────────────────────────────────────────────────┐
│                     GIAO DIỆN NGƯỜI DÙNG                       │
│  [App Shell + AudioPreloadOverlay Gate]                        │
│  ├── [KidLearningPage]                                         │
│  │   ├── PhonicsKaraokeStage  ├── KidReaderBoard / WordBubble  │
│  │   ├── PhonicsBadgeModal    ├── ParentLessonModal (Text-only)│
│  │   └── KidControlBar (Play / Mode / 8 Speeds)                │
│  └── [AlphabetLearningPage]                                    │
│      ├── 29 Chữ Cái (LetterCard)   ├── 11 Âm Ghép              │
│      ├── Bảng Vần (RimeCard)       └── Khay Ghép Vần (Tray)    │
└───────────────────────────────┬────────────────────────────────┘
                                │
┌───────────────────────────────┴────────────────────────────────┐
│                 TẦNG NGỮ ÂM & DỮ LIỆU ĐỌC                      │
│  [core/parser]                     [core/data]                 │
│  ├── vietnamesePhonics.ts          ├── grade1Lessons.ts        │
│  ├── vietnameseRules.ts            ├── vietnameseAlphabet.ts   │
│  └── vietnameseParser.ts           └── lessonStorage.ts        │
└───────────────────────────────┬────────────────────────────────┘
                                │
┌───────────────────────────────┴────────────────────────────────┐
│                 MỘT BỘ PHÁT & MỘT KHO ÂM THANH                 │
│  [LessonPlayer.ts] ──► [AudioLibrary.ts]                       │
│        │                     ├── componentSyllables.ts (177)   │
│        │                     ├── pendingKeys.ts (13)           │
│        ▼                     ├── vietnameseToneNormalize.ts    │
│  [AudioDspProcessor]         └── [AudioCacheService (IDB v2)]  │
│  (WSOLA 0.5x–1.2x)                 ▲                           │
│        │                     [AudioBundleLoader + sw.ts]       │
│        ▼                     (28 packs + syllables-index.json) │
│  [WebAudioEngine] (Single AudioContext)                        │
└────────────────────────────────────────────────────────────────┘
```

---

## 3. Tech Stack & Dependencies

- **Ngôn ngữ:** TypeScript `~5.7.2` (`strict`, `noUnusedLocals`, `noUnusedParameters`).
- **Frontend Framework:** React `^18.3.1` (Functional components, Hooks).
- **Build & PWA Tool:** Vite `^6.1.0`, `vite-plugin-pwa` `^2.0.0` (`injectManifest` với `src/sw.ts`), `workbox-precaching` `7.4.1`, `workbox-routing` `7.4.1`.
- **Giao diện & Typography:** Tailwind CSS `^3.4.17`, PostCSS, `lucide-react`, font `Mali` self-hosted offline (`@fontsource/mali`).
- **Âm thanh Client:** Web Audio API Native (`AudioContext`, `AudioBufferSourceNode`, `GainNode`) + WSOLA 2.0 thuần TypeScript.
- **Kho âm thanh Offline:** 28 gói VietSyllables `.bin` (76.593.953 bytes, 12.086 tiếng) + `syllables-index.<hash>.json`, lưu bền vững trong IndexedDB (`audio_packs`, `DB_VERSION = 2`).
- **Lưu trữ bài học Client:** `localStorage` (`tv1_active_lesson`).

---

## 4. Commands (Lệnh Thực Thi Chuẩn)

```bash
# Cài đặt thư viện phụ thuộc (Node.js >= 22.18)
npm ci

# Tải và xác minh 28 gói âm thanh (từ AUDIO_PACKS_ARCHIVE_URL hoặc kho local)
node scripts/ensure-audio-packs.js

# Kiểm tra tính toàn vẹn 28 gói và 12.086 lát byte
node scripts/verify-vietsyllables-packs.js

# Khởi chạy môi trường phát triển local
npm run dev

# Chạy toàn bộ bộ kiểm thử tự động (Node.js native test runner)
npm test

# Kiểm tra kiểu TypeScript và đóng gói production (kèm Service Worker)
npm run build

# Xem thử bản đóng gói production và kiểm thử offline
npm run preview
```

---

## 5. Project Structure (Cấu Trúc Thư Mục Thực Tế)

```
d:\Workspace\web_apps\app_hoc_danh_van
├── AGENTS.md                         # Quy ước và ranh giới dự án cho agent
├── README.md                         # Tài liệu tổng quan và luồng kỹ thuật hiện hành
├── SPEC.md                           # [Tài liệu này] Đặc tả hệ thống v3.0.0
├── danh_muc_am_thanh_lop_1.md        # Tài liệu tham khảo sư phạm âm vị lớp 1
├── docs/
│   ├── architecture.md               # Sơ đồ và hướng dẫn kiến trúc hợp nhất
│   ├── audio_guide.md                # Ghi chú lịch sử về Sprite và TTS trước đây
│   ├── bao_cao_giai_phap_cong_nghe.md# Tóm tắt giải pháp công nghệ (kèm banner phiên bản)
│   ├── decisions/                    # ADR-001..ADR-007
│   └── ideas/                        # Ý tưởng & đặc tả preload offline
├── tasks/
│   ├── plan.md                       # Kế hoạch triển khai theo từng đợt
│   └── todo.md                       # Danh sách task và checklist nghiệm thu
├── public/
│   ├── manifest.webmanifest
│   └── audio/
│       ├── syllables-index.<hash>.json # Chỉ mục 12.086 tiếng (gitignored, tải khi build)
│       └── packs/v1/pack_*.bin       # 28 gói MP3 gốc (gitignored, tải khi build)
├── raw-audio/
│   ├── manifest.json                 # Danh sách 177 khóa đang phát (dùng cho test & sync)
│   └── pending-rimes.json            # Danh sách 13 khóa chờ bổ sung mẫu
├── scripts/
│   ├── download-vietsyllables.js
│   ├── ensure-audio-packs.js
│   ├── pack-vietsyllables-bundle.js
│   ├── sync-vietsyllables-to-raw.js
│   └── verify-vietsyllables-packs.js
├── test/                             # Bộ kiểm thử tự động (node --test)
└── src/
    ├── types/index.ts
    ├── core/
    │   ├── parser/                   # vietnameseRules.ts, vietnamesePhonics.ts, vietnameseParser.ts
    │   ├── audio/                    # LessonPlayer.ts, AudioLibrary.ts, AudioBundleLoader.ts, ...
    │   └── data/                     # grade1Lessons.ts, lessonStorage.ts, vietnameseAlphabet.ts
    ├── components/
    │   ├── alphabet/                 # LetterCard.tsx, RimeCard.tsx, SoundBlendingTray.tsx
    │   ├── kid/                      # KidReaderBoard.tsx, WordBubble.tsx, PhonicsBadgeModal.tsx, PhonicsKaraokeStage.tsx
    │   ├── parent/                   # ParentLessonModal.tsx
    │   └── shared/                   # AudioPreloadOverlay.tsx, KidControlBar.tsx
    ├── pages/
    │   ├── KidLearningPage.tsx
    │   └── AlphabetLearningPage.tsx
    ├── App.tsx
    ├── main.tsx
    ├── index.css
    └── sw.ts
```

---

## 6. Code Conventions & Boundaries

### 6.1 Quy Chuẩn Lập Trình
- Sử dụng **Named Exports** cho components, classes và utilities (trừ export default ở `App.tsx`).
- Các hàm trong `src/core/parser/` bắt buộc là **Pure Functions**.
- Dùng duy nhất 1 `AudioContext` qua `WebAudioEngine`; chuyển tab hoặc bấm Dừng phải gọi `LessonPlayer.stop()`.
- UI trẻ em tuân thủ Fitts's Law (`>= 48px`), font `Mali` self-hosted offline, không chứa nhãn `'vowel'`/`'consonant'` hay phiên âm `/{soundLabel}/` trong `AlphabetLearningPage.tsx` và `LetterCard.tsx`.

### 6.2 Ranh Giới Bắt Buộc
- **Always:** Chạy `npm test` và `npm run build` trước khi hoàn tất; giữ đồng bộ `raw-audio/manifest.json`, `raw-audio/pending-rimes.json` và `src/core/audio/pendingKeys.ts`.
- **Never:** Không dùng Web Speech API (`window.speechSynthesis`); không nuốt ký tự xuống dòng `\n` trong thơ; không gọi CDN font/TTS ngoài khi đang học offline; không xóa ADR lịch sử.

---

## 7. Verification Criteria (Tiêu Chí Nghiệm Thu Nền Tảng)

- [x] **1 kho âm duy nhất 100% offline:** 28 gói VietSyllables (12.086 tiếng, SHA-256 hợp lệ), không phụ thuộc Zalo TTS hay Web Speech API.
- [x] **Luồng nhập bài tối giản:** Chỉ nhập/dán văn bản trong `ParentLessonModal.tsx`, không có `tesseract.js`, mở lại được bài cũ từ `localStorage`.
- [x] **Đầy đủ học liệu trong `Bảng Chữ Cái`:** Đủ 4 tab (`29 Chữ Cái`, `11 Âm Ghép`, `Bảng Vần`, `Khay Ghép Vần`), vẫn giữ thanh nav trên cùng 2 nút.
- [x] **Typography chuẩn lớp 1 offline:** Font `Mali` self-hosted `.woff2` được precache bởi Service Worker (`dist/sw.js`).
- [ ] **Nghiệm thu thực địa trước thi KHKT (Phase 5):** Thẩm âm & kiểm thử offline/nâng cấp trên iOS Safari, thiết bị thi thật và host phát hành.
