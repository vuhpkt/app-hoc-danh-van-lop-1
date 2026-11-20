# Kiến Trúc Hệ Thống (System Architecture Guide)

> Tài liệu này phản ánh kiến trúc hợp nhất đang dùng (28 gói VietSyllables offline, bỏ Sprite & Zalo TTS & OCR). Xem thêm [luồng kỹ thuật tóm tắt](../README.md#luồng-kỹ-thuật), [ADR-006](./decisions/ADR-006-unified-offline-vietsyllables-audio-library.md) và [ADR-007](./decisions/ADR-007-text-first-lesson-input-and-ocr-removal.md).

---

## 1. Sơ Đồ Kiến Trúc Tổng Thể (High-Level Architecture)

```mermaid
graph TD
    subgraph App_Shell["1. Khởi Tạo & App Shell Offline"]
        APO["AudioPreloadOverlay.tsx<br/>(Chặn vào app tới khi IndexedDB + SW sẵn sàng)"]
        SW["src/sw.ts + Workbox<br/>(Precache App Shell, font Mali .woff2 & chỉ mục)"]
        ABL["AudioBundleLoader.ts<br/>(Tải 28 gói .bin, xác minh SHA-256 & byteLength)"]
    end

    subgraph UI_Layer["2. Lớp Giao Diện Người Dùng (Montessori UI)"]
        KLP["KidLearningPage.tsx<br/>(Màn hình Bé Đọc & Karaoke 5 bước)"]
        ALP["AlphabetLearningPage.tsx<br/>(29 Chữ Cái | 11 Âm Ghép | Bảng Vần | Khay Ghép Vần)"]
        PLM["ParentLessonModal.tsx<br/>(Nạp/dán văn bản bài đọc, tương thích bài cũ)"]
    end

    subgraph Core_Phonics["3. Động Cơ Ngữ Âm Thuần Khiết (Phonics Core)"]
        TOK["tokenizeVietnameseText()<br/>(Tách từ, dấu câu, bảo toàn ngắt dòng \n)"]
        DEC["decomposeVietnameseWord() & generateSpellingFormula()<br/>(Bóc tách Âm đầu - Vần - Thanh chuẩn SGK)"]
    end

    subgraph Audio_Pipeline["4. Một Bộ Phát & Một Kho Âm Thanh"]
        LP["LessonPlayer.ts<br/>(Điều phối phát trơn, đánh vần, ghép vần, AbortController)"]
        AL["AudioLibrary.ts<br/>(Tra 12.086 tiếng, 177 khóa thành phần, 13 khóa pending)"]
        DSP["AudioDspProcessor.ts<br/>(WSOLA 2.0 runtime 8 mức tốc độ 0.5x–1.2x)"]
        WAE["WebAudioEngine.ts<br/>(1 AudioContext duy nhất & fade-in/out êm)"]
        ACS["AudioCacheService.ts<br/>(IndexedDB v2 store audio_packs)"]
    end

    APO --> ABL --> ACS
    APO --> SW
    KLP --> TOK --> DEC
    KLP --> LP
    ALP --> LP
    KLP --> PLM
    LP --> AL --> ACS
    LP --> DSP --> WAE
```

---

## 2. Luồng Phát Âm Thanh Chi Tiết (Audio Playback Flow)

```mermaid
sequenceDiagram
    autonumber
    actor User as Bé / Phụ Huynh
    participant UI as KidLearningPage / AlphabetLearningPage
    participant Player as LessonPlayer
    participant Lib as AudioLibrary
    participant IDB as AudioCacheService (IDB v2)
    participant DSP as AudioDspProcessor (WSOLA)
    participant WebAudio as WebAudioEngine

    User->>UI: Chạm thẻ từ / bấm Phát / Ghép vần
    UI->>Player: playSample() / playLesson() / playBlend()
    Player->>Lib: loadAudioIndex() & resolveLearningSample(label, options)

    alt Key nằm trong PENDING_COMPONENT_KEYS hoặc silent step
        Lib-->>Player: Trả về null (bỏ qua im lặng, không kêu beep)
        Player-->>UI: Vẫn highlight bước tiếp theo mượt mà
    else Tìm thấy trong syllables-index (12.086 tiếng / 177 khóa)
        Lib-->>Player: Trả về { p, o, l } (pack index, offset, length)
        Player->>Player: Kiểm tra LRU cache (tối đa 100 base buffers)
        opt Chưa có trong RAM
            Player->>IDB: readSample() cắt đúng slice MP3 từ pack_*.bin
            IDB-->>Player: ArrayBuffer MP3 gốc 44.1kHz
            Player->>WebAudio: decodeAudioData(bytes)
        end
        opt Tốc độ != 1.0x (0.5x–1.2x)
            Player->>DSP: stretchAudioBufferForSpeed(base, ctx, speed)
        end
        Player->>WebAudio: playBuffer() với GainNode fade 8ms
        WebAudio-->>User: Phát âm thanh tự nhiên, đồng bộ highlight
    end
```

---

## 3. Các Phân Hệ Cốt Lõi

### 3.1. Phân Hệ Ngữ Âm (`src/core/parser/vietnamesePhonics.ts`)
Hoàn toàn độc lập với UI và âm thanh:
- **`tokenizeVietnameseText(rawText)`**: Tách từ, dấu câu độc lập và giữ nguyên token `newline` cho bài thơ.
- **`decomposeVietnameseWord(word)`** & **`generateSpellingFormula(...)`**: Bóc tách âm đầu, vần, thanh theo quy tắc SGK Kết Nối Tri Thức (gồm xử lý vần khép tắc $p, t, c, ch$, biến thể `c/k/qu`, `g/gh`, `ng/ngh`, `gi`).

### 3.2. Phân Hệ Kho Âm & Phát Âm (`src/core/audio/`)
- **[`AudioBundleLoader.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioBundleLoader.ts)** & **[`AudioCacheService.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioCacheService.ts)**: Quản lý Preload Gate, kiểm tra `SHA-256` & `byteLength` của 28 gói `.bin`, lưu bền vững vào IndexedDB v2 (`audio_packs`), xử lý `onblocked` / `QuotaExceededError`.
- **[`AudioLibrary.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioLibrary.ts)**: Nạp chỉ mục `syllables-index.<hash>.json` (kiểm tra hash), ánh xạ 177 khóa thành phần từ `componentSyllables.ts`, hỗ trợ chuẩn hóa dấu cũ/mới (`vietnameseToneNormalize.ts`) và cắt đúng đoạn byte cần phát qua `readSample`.
- **[`LessonPlayer.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/LessonPlayer.ts)**: Một trình phát duy nhất cho bài đọc, bước đơn, bảng chữ cái, bảng vần và khay ghép vần. Dùng `AbortController` để lượt phát mới hoặc nút Dừng hủy ngay lượt giải mã/phát đang chờ, kết hợp bộ đệm LRU (100 `buffers`, 80 `stretched`).
- **[`AudioDspProcessor.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioDspProcessor.ts)**: WSOLA 2.0 thuần TypeScript hỗ trợ 8 mức tốc độ (`0.5x–1.2x`), bảo toàn cao độ giọng đọc.
- **[`WebAudioEngine.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/WebAudioEngine.ts)**: Duy trì duy nhất 1 `AudioContext` và mở khóa audio trên trình duyệt di động.

### 3.3. Phân Hệ Giao Diện (`src/pages/` & `src/components/`)
- **[`KidLearningPage.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/pages/KidLearningPage.tsx)**: Màn hình đọc bài (4 bài mẫu + bài phụ huynh nhập qua [`ParentLessonModal.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/components/parent/ParentLessonModal.tsx)), sân khấu Karaoke [`PhonicsKaraokeStage.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/components/kid/PhonicsKaraokeStage.tsx), modal bóc tách 3 màu [`PhonicsBadgeModal.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/components/kid/PhonicsBadgeModal.tsx) và thanh điều khiển [`KidControlBar.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/components/shared/KidControlBar.tsx).
- **[`AlphabetLearningPage.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/pages/AlphabetLearningPage.tsx)**: Màn hình 4 tab (`29 Chữ Cái`, `11 Âm Ghép`, `Bảng Vần` với [`RimeCard.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/components/alphabet/RimeCard.tsx), và `Khay Ghép Vần` với [`SoundBlendingTray.tsx`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/components/alphabet/SoundBlendingTray.tsx)).

---

## 4. Quản Lý Bộ Nhớ & Offline PWA

1. **Một `AudioContext` duy nhất:** Tránh rò rỉ tài nguyên và lỗi Autoplay Policy trên iOS/Android.
2. **Giải mã theo nhu cầu (On-demand Slice Decoding):** Không giải mã toàn bộ 73 MiB âm thanh vào RAM cùng lúc; `LessonPlayer` giữ tối đa 100 clip gốc và 80 clip đã kéo giãn trong RAM.
3. **Phân tách tầng lưu trữ Offline:** Service Worker ([`src/sw.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/sw.ts)) precache App Shell (HTML/JS/CSS, font `Mali` `.woff2`) và file chỉ mục `syllables-index.<hash>.json`, còn 28 gói `.bin` (~73,05 MiB) được quản lý bền vững trong IndexedDB v2.
