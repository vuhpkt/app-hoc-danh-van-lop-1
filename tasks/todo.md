# Danh Sách Nhiệm Vụ (Task List) - App Học Đánh Vần Tiếng Việt Lớp 1

> **Căn cứ kế hoạch:** [tasks/plan.md](file:///d:/Workspace/web_apps/app_hoc_danh_van/tasks/plan.md) & [SPEC.md](file:///d:/Workspace/web_apps/app_hoc_danh_van/SPEC.md)  
> **Trạng thái tổng thể:** **HOÀN THÀNH 100% TOÀN BỘ CÁC GIAI ĐOẠN** (Bao gồm nghiên cứu DSP & đồng bộ âm thanh kho gốc).

---

## Phase 1: Tái Cấu Trúc Nền Tảng & Dọn Dẹp Mã Nguồn
- [x] **Task 1.1: Trừu tượng hóa Service Layer (`IAudioStorage` & `ITtsService`)**
  - Contracts `IAudioStorage` và `ITtsService` trong `src/types/index.ts`. `AudioCacheService.ts` và `ZaloTtsClient.ts` tuân theo contracts.
- [x] **Task 1.2: Xóa bỏ component thừa `src/components/ControlBar.tsx`**
  - Xóa component cũ không dùng, tránh xung đột với `KidControlBar.tsx`.
- [x] **Task 1.3: Dọn dẹp file thử nghiệm tạm trong `scripts/`**
  - Xóa sạch các file script debug tạm `.wav`, `.cjs`, `.js`.

### ── Checkpoint 1: Nền tảng sạch sẽ, build và test pass 100% [ĐÃ ĐẠT] ──

---

## Phase 2: Triển Khai Xử Lý Âm Thanh DSP & Tinh Chỉnh TTS
- [x] **Task 2.1: Cải tiến thuật toán cắt lọc DSP trong `AudioDspProcessor.ts`**
  - Pre-roll 25ms, decay tail 80ms, chống cụt âm đầu/đuôi.
- [x] **Task 2.2: Tinh chỉnh Zalo TTS Client tốc độ chuẩn hóa**
  - Khắc phục lỗi 404 Zalo CDN worker với định dạng tốc độ chuẩn 1 chữ số thập phân.
- [x] **Task 2.3: Tối ưu hóa ngắt dứt khoát khi bấm Dừng (Stop)**
  - Ngắt GainNode trong 3ms và hủy toàn bộ timer/request ngầm khi bấm Stop.
- [x] **Task 2.4: Bố trí công cụ thẩm âm trực quan**
  - Thẩm âm trực tiếp trên loa trình duyệt.

### ── Checkpoint 2: Nghiệm thu âm thanh DSP cơ bản [ĐÃ ĐẠT] ──

---

## Phase 3: Nâng Cấp Core Parser & Tokenizer Đa Dòng
- [x] **Task 3.1:** Thêm `'newline'` vào `Token['type']` trong `src/types/index.ts`.
- [x] **Task 3.2:** Viết lại `tokenizeVietnameseText` trong `src/core/parser/vietnamesePhonics.ts` (tách từ, tách dấu câu, giữ ngắt dòng `\n`).
- [x] **Task 3.3:** Viết unit test `test/tokenizer.test.js` kiểm tra bảo toàn khổ thơ và dấu câu (Pass 100%).

### ── Checkpoint 3: Tokenizer chuẩn xác mọi bài thơ và dấu câu [ĐÃ ĐẠT] ──

---

## Phase 4: Hoàn Thiện Giao Diện Bé Học & Modal Nạp Bài Phụ Huynh 2-in-1
- [x] **Task 4.1:** Cập nhật `KidReaderBoard.tsx` & `WordBubble.tsx` hiển thị đúng từng dòng thơ và tách dấu câu.
- [x] **Task 4.2:** Xây dựng `ParentLessonModal.tsx` 2 tab: Dán văn bản trực tiếp + Quét ảnh OCR kèm rà soát sửa nhanh.
- [x] **Task 4.3:** Kết nối vào `KidLearningPage.tsx` và lưu bài học gần nhất vào `localStorage`.

### ── Checkpoint 4: Bé học bài trơn tru, Phụ huynh nạp bài dễ dàng [ĐÃ ĐẠT] ──

---

## Phase 5: Kiểm Thử Toàn Diện & Đóng Gói
- [x] **Task 5.1:** Chạy toàn bộ test suites `npm test` đạt 100% pass (50/50 tests ban đầu).
- [x] **Task 5.2:** `npm run build` tạo thư mục `dist/` hoàn chỉnh 0 lỗi TypeScript.

### ── Checkpoint 5: Đóng gói bản phát hành đầu tiên [ĐÃ ĐẠT] ──

---

## Phase 6: Nghiên Cứu DSP Playground & Đồng Bộ 100% Thuật Toán Âm Thanh
- [x] **Task 6.1: Xây dựng Audio DSP Playground (`Playground.tsx`)**
  - Cho phép người dùng A/B testing trực quan giữa các thuật toán DSP.
- [x] **Task 6.2: Tìm ra thuật toán xử lý âm thanh hay nhất (`master_sprite_sync`)**
  - Tốc độ giọng đọc chuẩn SGK Lớp 1: **0.8x**.
  - Hann Windowing 12ms làm mịn 2 đầu, Hard zero 64 samples chống DC offset.
  - Biquad Peaking EQ ấm áp (boost 220Hz +2.2dB, cắt chói 3.6kHz -2.2dB), Micro-Ambience phòng thu tự nhiên.
- [x] **Task 6.3: Đồng bộ 100% DSP giữa Client và Kho Gốc trên máy**
  - Tự động tải từ mới qua Zalo AI chuẩn 0.8x, lưu vào IndexedDB dưới dạng WAV 16-bit PCM đã xử lý DSP hoàn chỉnh.

### ── Checkpoint 6: Thuật toán âm thanh hay nhất & đồng bộ 100% [ĐÃ ĐẠT] ──

---

## Phase 7: Khắc Phục Triệt Để Lệch Pha Âm Thanh Trên Màn Hình Bé Đọc
- [x] **Task 7.1: Điều tra và phát hiện nguyên nhân gốc rễ (Root Cause Analysis)**
  - Phát hiện lỗi "MP3 Decoder Pop Header" tại mẫu `0..15` khiến thuật toán đóng gói cũ để sót **~200ms khoảng lặng giả** ở đầu các clip Master Sprite (`cây`, `hỏi`...).
  - Phát hiện xung đột giữa Dấu thanh hỏi (`thanh__hoi`) và Từ vựng hỏi (`tu__hoi`).
- [x] **Task 7.2: Sửa `scripts/build-audio-sprite.js` & đóng gói lại Master Sprite**
  - Bỏ qua 64 mẫu đầu tiên, chèn pre-roll an toàn 15ms.
  - Tái tạo toàn bộ `sprite-main.mp3`, `sprite-main.webm`, `audio-map.json`.
  - Tổng thời lượng sprite giảm từ **135s** xuống **93.67s** (cắt sạch hơn 40s khoảng lặng rác ở đầu các từ).
  - Thời lượng clip `tu__cay` giảm từ 0.461s $\rightarrow$ **0.276s** (phát âm tức thì < 15ms).
- [x] **Task 7.3: Tải từ vựng `"hỏi"` (`tu__hoi.mp3`) chuẩn 0.8x vào Kho Gốc**
  - Phân tách rõ: Đọc câu dùng `tu__hoi`, đánh vần mẩu âm dùng `thanh__hoi`.
- [x] **Task 7.4: Nạp trước Master Sprite khi vào Màn Hình Bé Đọc**
  - Thêm `useEffect` nạp `loadSprite()` trên `KidLearningPage.tsx` và tự động kiểm tra sprite trong `preloadAudio`.
- [x] **Task 7.5: Nâng cấp Cache Version lên `v_synced_v3_`**
  - Tự động bỏ qua cache cũ trong IndexedDB để nạp âm thanh chuẩn DSP mới nhất.
- [x] **Task 7.6: Kiểm thử toàn diện**
  - **60/60 unit tests PASS (100%)**.
  - `npm run build` thành công trong 2.39s.

### ── Checkpoint 7: Âm thanh đồng bộ 100% tức thì trên mọi màn hình [HOÀN TẤT XUẤT SẮC] ──

---

## Phase 8: Nghiên Cứu & Tối Giản Hóa Giao Diện UI/UX (Chuẩn Montessori)
- [x] **Task 8.1: Nghiên cứu UI/UX & Xây dựng Nguyên mẫu tương tác**
  - Xây dựng `minimalist_ui_concept.html` áp dụng triết lý "Trang Sách Giấy Ngà Ấm", phím bấm Fitts's Law $\ge 48\text{px}$.
- [x] **Task 8.2: Nâng cấp Bảng đọc & Thẻ từ vựng Tactile Magnetic Tile**
  - Cập nhật `WordBubble.tsx` (thẻ gỗ nam châm, active amber-400, bỏ tooltip bounce) và `KidReaderBoard.tsx` (trang sách mở `#FAF8F5`).
- [x] **Task 8.3: Tối giản Thanh điều khiển nổi Floating Control Dock**
  - Tích hợp cụm Play, Capsule Mode Switch và Tốc độ Thỏ 0.8x / Rùa 0.6x vào `KidControlBar.tsx`.
- [x] **Task 8.4: Tách biệt Góc Phụ Huynh & Loại bỏ 100% biệt ngữ kỹ thuật**
  - Cập nhật `KidLearningPage.tsx`: Chuyển danh sách bài sang Pill Carousel 1 dòng, ẩn banner DSP/Zalo AI thành vi thông báo nhẹ, đưa xóa cache vào menu Settings.
- [x] **Task 8.5: Bảng bóc tách ngữ âm Pastel Montessori**
  - Cập nhật `PhonicsBadgeModal.tsx` với 3 màu pastel dịu mát: Âm đầu xanh trời, Vần vàng mơ, Dấu thanh hồng phấn.
- [x] **Task 8.6: Kiểm thử TDD & Đóng gói sản phẩm**
  - Viết suite `test/kid_ui_minimalist.test.js`: **63/63 tests PASS (100%)**.
  - `npm run build` thành công trong 2.39s.

### ── Checkpoint 8: Giao diện tối giản, thanh lịch, chuẩn sư phạm hoàn tất 100% [XUẤT SẮC] ──

---

## Phase 9: Làm Sạch Kho Âm Cũ & Tải Lại 100% Chuẩn Zalo AI
- [x] **Task 9.1: Sao lưu an toàn thư mục `raw-audio/`**
  - Đã sao chép toàn bộ 340 files sang `raw-audio-backup/` phòng ngừa rủi ro kết nối.
- [x] **Task 9.2: Bổ sung từ vựng `tu__hoi` vào `scripts/generate-zalo-tts.js`**
  - Đã có đủ 280 mẩu âm chuẩn khớp 100% với `TOKEN_TO_SPRITE_KEY_MAP`. Test `test/audio_dataset_coverage.test.js` PASS 100%.
- [x] **Task 9.3: Dọn sạch 339 file mp3 cũ và rác trong `raw-audio/`**
  - Đã xóa sạch thư mục `raw-audio/` (0 files), loại bỏ triệt để 59 file rác và các clip cũ.
- [x] **Task 9.4: Tải mới 100% 280 mẩu âm qua Zalo AI TTS API (`npm run generate:zalo`)**
  - Giọng Nữ Bắc Ngọc Huyền, tốc độ SGK 0.8x, 280/280 files hợp lệ (>13KB), manifest 280 items chuẩn.
- [x] **Task 9.5: Đóng gói lại Master Audio Sprite (`npm run build:sprite`)**
  - Đóng gói 280 mẩu âm thành `sprite-main.mp3` (741KB) và `sprite-main.webm` (569KB), `audio-map.json` (280 keys).
  - Thuật toán DSP skip 64 samples chống pop, pre-roll 15ms, smart natural decay và Hann Windowing 12ms.
- [x] **Task 9.6: Nâng cấp Cache version client lên `v_synced_v4_` trong `AudioCacheService.ts`**
  - Đã đổi `CACHE_PREFIX` thành `'v_synced_v4_'`, bỏ qua toàn bộ cache cũ để nạp Master Sprite mới.
- [x] **Task 9.7: Kiểm thử tự động & Nghiệm thu thẩm âm**
  - Viết suite `test/sprite_integrity.test.js` và `test/audio_dataset_coverage.test.js`.
  - **74/74 tests PASS (100%)**, `npm run build` thành công xuất sắc (15.82s).

---

## Phase 10: Cân Bằng Độ Ngân & Nhịp Điệu Âm Học Cho "em", "lo" (v4.2.0)
- [x] **Task 10.1: Điều tra nguyên nhân gốc rễ (Deep Root Cause)**
  - Đo đạc Waveform Energy Profile: Từ "em" (`tu__em.mp3` & `van__em.mp3`) có active speech chỉ 187ms, đỉnh chỉ 0.46. Từ "lo" (`tu__lo.mp3`) có active speech chỉ 241ms (so với từ chuẩn 335ms - 457ms).
  - Phát hiện thiếu mapping `'em': 'tu__em'` trong `TOKEN_TO_SPRITE_KEY_MAP` (Bài 1).
- [x] **Task 10.2: Xây dựng công cụ kéo giãn âm học tự nhiên (`scripts/stretch-raw-audio.js`)**
  - Sử dụng thuật toán WSOLA (`atempo`) bảo toàn cao độ:
    * `tu__em.mp3` & `van__em.mp3`: kéo giãn lên 307ms, tăng gain volume lên 1.8 (đỉnh 0.813).
    * `tu__lo.mp3`: kéo giãn lên 335ms, volume 1.05 (đỉnh 0.829).
    * Các từ ngắn khác (`ve`, `co`): kéo giãn lên 280ms - 310ms.
- [x] **Task 10.3: Cập nhật SpriteManager & Cache-Busting lên `v4.2.0`**
  - Bổ sung `'em': 'tu__em'` vào nhóm Bài 1.
  - Nâng `SPRITE_VERSION = 'v4.2.0'` để ép trình duyệt tải ngay Master Sprite mới, loại bỏ 100% cache cũ.
- [x] **Task 10.4: Đóng gói lại Master Audio Sprite (`npm run build:sprite`)**
  - Tái tạo `sprite-main.mp3` (1020KB), `sprite-main.webm` (696KB), `audio-map.json` (280 clips).
- [x] **Task 10.5: Kiểm thử TDD toàn diện**
  - Cập nhật và bổ sung test cases âm học: **77/77 tests PASS (100%)**.
  - TypeScript build thành công 0 lỗi.

### ── Checkpoint 10: Âm thanh tự nhiên, ngân vang tròn trịa, cân bằng nhịp điệu 100% [HOÀN TẤT] ──

---

## Phase 11: Mastering Toàn Diện 280 Mẩu Âm Kho Gốc & Thuật Toán WSOLA In-Browser (v4.3.0)
- [x] **Task 11.1: Xây dựng kịch bản Mastering tự động hóa 100% (`scripts/master-audio-dataset.js`)**
  - Quét toàn bộ 280 mẩu âm từ nguồn gốc bất biến `raw-audio-backup/`.
  - Tự động đo đạc thời lượng nói thực tế (Active Speech) và biên độ đỉnh (Peak).
  - Tự động áp dụng bộ lọc WSOLA (`atempo`) kéo giãn thời lượng đạt chuẩn sư phạm:
    * Vần mở/vang (như *"vui"*, *"lo"*, *"em"*, *"chim"*, *"cây"*, *"cô"*): chuẩn hóa $\ge 300\text{ms}$.
    * Vần khép tắc $p, t, c, ch$ (như *"học"*, *"bắt"*, *"sạch"*, *"vịt"*, *"gập"*): chuẩn hóa $\ge 220\text{ms}$.
  - Chuẩn hóa biên độ đỉnh của **100% mẩu âm (280 clips)** về chuẩn $0.86 \pm 0.02$ ($-1.3\text{dBFS}$).
- [x] **Task 11.2: Tái đóng gói Master Audio Sprite & Kích hoạt Cache-Busting `v4.3.0`**
  - Đóng gói 280 clips đạt chuẩn vào `public/audio/sprite-main.mp3`, `sprite-main.webm` và `audio-map.json`.
  - Nâng `SpriteManager.SPRITE_VERSION = 'v4.3.0'` để ép trình duyệt xóa sạch cache đĩa cũ.
- [x] **Task 11.3: Tích hợp thuật toán WSOLA thuần TypeScript In-Browser vào `AudioDspProcessor.ts`**
  - Xây dựng hàm `wsolaTimeStretch` xử lý trực tiếp trên mảng `Float32Array` trong trình duyệt ($< 10\text{ms}$, bảo toàn $100\%$ cao độ).
  - Tích hợp `processDynamicWord`: khi người dùng nạp từ mới ngoài kho có thời lượng $< 260\text{ms}$, tự động kéo giãn lên $300\text{ms} - 320\text{ms}$, chèn $50\text{ms}$ pre-roll, $140\text{ms}$ decay tail, Hann windowing $12\text{ms}$ và chuẩn hóa đỉnh về $0.89$ ($-1\text{dBFS}$).
  - Xuất định dạng 16-bit PCM WAV tương thích hoàn toàn với IndexedDB offline storage.
- [x] **Task 11.4: Bộ kiểm thử hồi quy độc lập 3 vòng phản biện (Adversarial Review & Victory Audit)**
  - Viết suite `test/pedagogical_mastering.test.js` kiểm tra độ nguyên vẹn, dạng sóng và các trường hợp biên.
  - **108/108 tests PASS (100%)**, `npm run build` thành công xuất sắc 0 lỗi (2.48s).

### ── Checkpoint 11: Bộ âm thanh đạt chất lượng sư phạm hoàn hảo toàn diện v4.3.0 [CHIẾN THẮNG TUYỆT ĐỐI] ──

---

## Phase 12: Màn Hình Bảng Chữ Cái & Khay Ghép Vần Tương Tác (Montessori Phonics Lab)
- [x] **Task 12.1: Xây dựng bộ dữ liệu ngữ âm chuẩn (`src/core/data/vietnameseAlphabet.ts`)**
  - Khai báo 29 chữ cái tiếng Việt kèm nhãn phát âm theo Âm ("bờ", "cờ", "dờ"...) và sprite key tương ứng.
  - Khai báo 11 phụ âm ghép (`ch`, `tr`, `ng`, `kh`...) và sprite key.
  - Khai báo ~145 vần chia theo 4 họ vần kèm công thức đánh vần mẩu (`spellingSteps` trỏ vào sprite keys).
- [x] **Task 12.2: Xây dựng các component thẻ chữ và thẻ vần (`LetterCard.tsx`, `RimeCard.tsx`)**
  - Thiết kế thẻ gỗ nam châm xúc giác chuẩn Fitts ($\ge 56\text{px}$) trên nền giấy ngà ấm `#FAF8F5`.
  - Nút kép trên thẻ vần: Đọc trơn và đánh vần mẩu bóc tách từng bước (*"a - ngờ - ang"*).
- [x] **Task 12.3: Xây dựng Khay Ghép Vần Tương Tác (`SoundBlendingTray.tsx`)**
  - Cho phép bé chọn 1 phụ âm đầu + 1 vần và bấm "Ghép Vần".
  - Tự động phát chuỗi âm thanh ghép nối mượt mà từ Master Sprite (ví dụ: *"bờ - an - ban"*).
- [x] **Task 12.4: Xây dựng trang `AlphabetLearningPage.tsx` & Tích hợp Header Navigation vào `App.tsx`**
  - Quản lý 3 Tab: 29 Chữ cái | 11 Phụ âm ghép | Bảng vần & Khay ghép âm.
  - Cập nhật Header Capsule Toggle trên `App.tsx`: [📖 Bài Đọc SGK] ⟷ [🔤 Bảng Chữ Cái & Âm] ⟷ [🧪 Lab].
- [x] **Task 12.5: Viết bộ kiểm thử TDD tự động (`test/alphabet_board.test.js`) & Đóng gói hoàn thiện**
  - Kiểm tra độ phủ 100% của chữ cái, phụ âm ghép và vần với Master Sprite (116/116 tests pass).
  - Chạy `npm test` và `npm run build` hoàn thành 100% với 0 lỗi.

### ── Checkpoint 12: Bảng Chữ Cái & Khay Ghép Vần Hoàn Hảo Sẵn Sàng Nghiệm Thu [ĐÃ ĐẠT] ──
 
---
 
## Phase 13: Đại Tu Âm Học Phụ Âm & Tối Giản Bảng Chữ Cái (Phonics Defect Elimination & Clean Montessori Redesign)
- [x] **Task 13.1: Rà soát & Audit âm học toàn bộ 28 phụ âm đơn và ghép**
  - Viết script `scripts/audit-consonant-acoustics.js` đo đạc thông số thời lượng và peak của 28 clip `am_dau__*`.
  - Bắt lỗi prompt sai (`am_dau__gh` bị gán `"ghờ"` đọc thành "gâu", `am_dau__ngh` bị gán `"nghờ"`).
- [x] **Task 13.2: Sửa âm thanh lỗi (am_dau__gh -> "gờ", am_dau__ngh -> "ngờ"), Master & Đóng gói Sprite v4.4.0**
  - Thay thế `raw-audio-backup/am_dau__gh.mp3` bằng âm chuẩn "gờ" (/ɣ/), `am_dau__ngh.mp3` bằng âm chuẩn "ngờ" (/ŋ/).
  - Cập nhật prompt trong `scripts/generate-zalo-tts.js`.
  - Chạy `scripts/master-audio-dataset.js` chuẩn hóa peak $0.86 \pm 0.02$, thời lượng $\ge 300\text{ms}$.
  - Đóng gói Master Sprite mới và nâng `SPRITE_VERSION = 'v4.4.0'` trong `SpriteManager.ts`.
- [x] **Task 13.3: Bỏ phân chia Nguyên âm / Phụ âm khỏi giao diện**
  - Xóa badge "Nguyên âm" / "Phụ âm" trên `LetterCard.tsx`.
  - Xóa 3 nút lọc "Tất cả", "Nguyên âm", "Phụ âm" trên `AlphabetLearningPage.tsx`.
  - Đồng bộ 29 chữ cái về một giao diện thẻ ngà ấm `#FFFDF9` thống nhất.
- [x] **Task 13.4: Bỏ hoàn toàn các phiên âm gạch chéo (/{soundLabel}/)**
  - Xóa `/{soundLabel}/` khỏi `LetterCard.tsx` và thẻ phụ âm ghép ở Tab 2.
  - Thẻ chữ chỉ hiển thị mặt chữ to rõ (`A a`, `Ă ă`, `B b`...), icon loa chuyển động khi đang phát âm.
- [x] **Task 13.5: Cập nhật bộ kiểm thử TDD tự động (`test/alphabet_board.test.js`) & Build Production**
  - Kiểm tra toạ độ và thời lượng âm học `am_dau__gh`, `am_dau__ngh` và giao diện tối giản.
  - Chạy `npm test` và `npm run build` đạt 100% pass 0 lỗi.

### ── Checkpoint 13: Âm Học Chuẩn Xác & Giao Diện Tối Giản Hoàn Hảo [ĐÃ HOÀN THÀNH XUẤT SẮC] ──

---

## Phase 14: Chuẩn Hóa Đánh Vần 5 Bước (l - ơp - lơp - sắc - lớp) & Sân Khấu Karaoke Ngữ Âm Giao Diện Bé Đọc
- [x] **Task 14.1: Cập nhật Parser Ngữ Âm chuẩn hóa 5 bước cho mọi âm tiết có thanh**
  - Cập nhật `generateSpellingFormula` trong `src/core/parser/vietnamesePhonics.ts`.
  - Từ "lớp" phân rã chính xác: `['l', 'ơp', 'lơp', 'sắc', 'lớp']`.
  - Mọi từ có thanh điệu khác ("bắt", "học", "hát", "vịt", "sách") đều chuẩn hóa 5 bước `[âm đầu, vần không dấu, tiếng thanh ngang, thanh, từ hoàn chỉnh]`.
- [x] **Task 14.2: Tích hợp Audio Clips & Ánh xạ Sprite cho công thức 5 bước**
  - Bổ sung `tu__lop.mp3` và `tu__lop_ngang.mp3` vào kho âm thanh.
  - Cập nhật `TOKEN_TO_SPRITE_KEY_MAP` trong `SpriteManager.ts` cho các tiếng thanh ngang và từ mới.
  - Nâng `SPRITE_VERSION = 'v4.6.0'` và đóng gói Master Audio Sprite.
- [x] **Task 14.3: Xây dựng Component `PhonicsKaraokeStage.tsx`**
  - Thiết kế thẻ bài Montessori lớn ($\ge 56\text{px}$), hiển thị chuỗi phân rã ngữ âm.
  - Highlight Karaoke thời gian thực theo `activeStepIndex` (viền vàng hổ phách, scale-110, icon loa).
  - Tương tác 1-chạm: Bé bấm vào từng thẻ trên sân khấu để nghe lại âm thanh của riêng bước đó.
- [x] **Task 14.4: Tích hợp Sân Khấu vào `KidLearningPage.tsx` Phía Trên Bảng Bài Đọc (Option 1)**
  - Đặt Sân khấu phía trên `KidReaderBoard` trong chế độ `spelling`.
  - Kết nối callbacks `onStepChange` từ `AudioSpritePlayer` với `activeSubStepIndex`.
  - Tự động chuyển từ và đồng bộ nhịp điệu khi phát đọc toàn bài hoặc khi chạm vào từ.
- [x] **Task 14.5: Kiểm thử Hồi quy Toàn diện & Đóng gói Production**
  - Viết unit tests kiểm tra phân rã 5 bước và tương tác sân khấu Karaoke (`test/phonics_5step.test.js`, `test/phonics_karaoke_stage.test.js`).
  - Chạy `npm test` (132/132 tests PASS 100%) và `npm run build` (0 lỗi TypeScript, 2.28s).

### ── Checkpoint 14: Đánh Vần 5 Bước Sư Phạm & Sân Khấu Karaoke Hoàn Hảo [ĐÃ HOÀN THÀNH XUẤT SẮC] ──
- [x] Từ "lớp" và các từ có dấu thanh đánh vần chuẩn 5 bước `l - ơp - lơp - sắc - lớp`.
- [x] Sân khấu hiển thị nổi bật phía trên bài đọc, Karaoke sáng từng bước đồng bộ giọng đọc.
- [x] Toàn bộ test suite PASS (132/132 tests), build production sạch sẽ 0 lỗi.

---

## Phase 15: Hệ Thống Tốc Độ Đọc 8 Mức Mượt Như YouTube (0.5x – 1.2x, WSOLA 2.0 Chống Rè/Nổ & Live Speed)

### Task 15.1: Nâng cấp thuật toán WSOLA 2.0 chống rè/nổ cho dải tốc độ 0.5x – 1.2x

**Description:** Nâng cấp bộ co giãn thời gian `wsolaTimeStretch` và bổ sung hàm `stretchAudioBufferForSpeed` trong `src/core/audio/AudioDspProcessor.ts`. Mở rộng cửa sổ phân tích lên `32ms` (`synHop = 16ms` chuẩn Constant Overlap-Add) và bán kính tìm kiếm tương đồng `maxDelta = 12ms` để bao phủ trọn vẹn chu kỳ cơ bản $T_0$ của giọng đọc tiếng Việt ở cả các dấu thanh trầm (`huyền`, `nặng`, `hỏi`), kết hợp chuẩn hóa tương quan chéo kép (Normalized Cross-Correlation), ngưỡng năng lượng tĩnh chống trượt pha vùng lặng và làm mịn biên Hann 10ms + 64-sample Zero-Clamp chống nổ lụp bụp.

**Acceptance criteria:**
- [x] Kéo giãn và nén âm thanh mượt mà trên toàn bộ 8 mức tốc độ `0.5x, 0.6x, 0.7x, 0.8x, 0.9x, 1.0x, 1.1x, 1.2x` (`stretchFactor = 1 / speed`).
- [x] Ở mức `1.0x`, trả về trực tiếp buffer gốc (zero-copy, không tốn CPU xử lý).
- [x] Bảo toàn cao độ giọng đọc (sai số tần số cơ bản $< 5\text{Hz}$ trên mọi mức `0.5x – 1.2x`).
- [x] Không có bước nhảy biên độ đột ngột (discontinuity) gây tiếng nổ/rè, và 32 mẫu đầu/cuối luôn được kẹp về `0.0`.

**Verification:**
- [x] Tests pass: `node --experimental-strip-types --test test/pedagogical_mastering.test.js`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Kiểm tra dạng sóng đầu ra của `0.5x`, `0.6x`, `1.2x` liên tục, đồng pha, không gợn răng cưa.

**Dependencies:** None

**Files likely touched:**
- `src/core/audio/AudioDspProcessor.ts`

**Estimated scope:** Small (1 file)

---

### Task 15.2: Tích hợp phát âm theo tốc độ, LRU Buffer Cache và Live Speed vào `SpriteManager` & `WebAudioEngine`

**Description:** Cập nhật `SpriteManager.ts` và `WebAudioEngine.ts` để hỗ trợ trạng thái tốc độ hiện tại (`currentSpeed`, mặc định `1.0x`), truyền `speed` vào `playAudioSegment(spriteKeyOrToken, speed?)`, và quản lý bộ nhớ đệm `stretchedClipCache` theo cơ chế LRU (giới hạn tối đa 80 clips đã co giãn trong RAM để bảo vệ bộ nhớ). Cập nhật công thức `calculateSilencePadding(speed)` mượt mà từ `0.5x` đến `1.2x`.

**Acceptance criteria:**
- [x] `spriteManager.setSpeed(speed)` và `spriteManager.getSpeed()` chuẩn hóa tốc độ trong dải `[0.5, 1.2]` (mặc định `1.0`).
- [x] `spriteManager.playAudioSegment(token, speed)` phát đúng bản âm thanh đã co giãn mượt ở tốc độ yêu cầu với Gain Envelope chống click/pop.
- [x] Bộ nhớ đệm `stretchedClipCache` tự động tái sử dụng buffer đã tính cho cùng `(key, speed)` và tự động giải phóng mục cũ nhất khi vượt quá 80 mục.
- [x] Trong `playPhonicsSequence`, tốc độ và khoảng nghỉ giữa các mẩu âm tự động đọc từ `this.currentSpeed` theo thời gian thực ở mỗi bước.

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Phát 1 từ và chuỗi đánh vần ở `0.5x`, `1.0x`, `1.2x` nghe rõ sự thay đổi tốc độ của chính giọng đọc mà không đổi tông giọng.

**Dependencies:** Task 15.1

**Files likely touched:**
- `src/core/audio/SpriteManager.ts`
- `src/core/audio/WebAudioEngine.ts`

**Estimated scope:** Small (2 files)

---

### Task 15.3: Cập nhật `AudioSpritePlayer` đồng bộ tốc độ giọng đọc & khoảng nghỉ thời gian thực (Live Speed)

**Description:** Cập nhật `AudioSpritePlayer.ts` để mọi hàm phát (`playFluentWord`, `playSpellingSequence`, `playSentenceFluent`, `playSentenceSpelling`) đều truyền tốc độ xuống `spriteManager.playAudioSegment` và đọc tốc độ động (`spriteManager.getSpeed()`) ngay trong vòng lặp phát từng từ/mẩu âm. Nhờ đó, khi người dùng đổi tốc độ lúc bài đang đọc dở, từ/mẩu âm kế tiếp và khoảng nghỉ kế tiếp áp dụng tốc độ mới ngay lập tức mà không làm đứt quãng tiến trình đọc.

**Acceptance criteria:**
- [x] `playSentenceFluent` và `playSentenceSpelling` cập nhật `spriteManager.setSpeed(speed)` khi khởi chạy và lấy tốc độ live ở từng bước trong vòng lặp.
- [x] Khoảng nghỉ giữa các từ (`calculateInterWordGap(liveSpeed, punctuationAfter)`) và giữa các mẩu âm (`calculateSilencePadding(liveSpeed)`) tỷ lệ thuận mượt mà trên toàn dải `0.5x – 1.2x`.
- [x] Đổi tốc độ giữa chừng khi đang phát câu không làm reset hay dừng câu đang đọc.

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Bấm "Đọc cho bé nghe", đổi tốc độ liên tục giữa `0.5x`, `0.8x`, `1.2x` trong lúc đang đọc và xác nhận từ tiếp theo đổi tốc độ ngay.

**Dependencies:** Task 15.2

**Files likely touched:**
- `src/core/audio/AudioSpritePlayer.ts`

**Estimated scope:** Small (1 file)

---

### ── Checkpoint 15A: Sau Tasks 15.1 – 15.3 (Core Audio & Live Speed Engine) [ĐÃ ĐẠT] ──
- [x] All existing tests pass (`npm test`)
- [x] Application builds without TypeScript/Vite errors (`npm run build`)
- [x] Core audio engine stretches both voice duration and silence gaps cleanly across `0.5x – 1.2x`

---

### Task 15.4: Thiết kế UI điều khiển tốc độ 8 mức kiểu YouTube trên `KidControlBar` & kết nối toàn ứng dụng

**Description:** Thay thế 2 nút Rùa/Thỏ cố định trên `src/components/shared/KidControlBar.tsx` bằng cụm điều khiển tốc độ kiểu YouTube tinh gọn: có nút giảm `[-]`, nút hiển thị mức tốc độ hiện tại (`0.5x` đến `1.2x`, mở menu popup chọn nhanh 8 mức khi nhấn vào) và nút tăng `[+]`. Cập nhật tốc độ mặc định trên `KidLearningPage.tsx` và `PhonicsBadgeModal.tsx` sang `1.0x`, đồng thời gọi `spriteManager.setSpeed(newSpeed)` ngay khi người dùng chỉnh tốc độ để tác động live lên bài đang phát.

**Acceptance criteria:**
- [x] Hỗ trợ đầy đủ 8 mức tốc độ chuẩn: `0.5x, 0.6x, 0.7x, 0.8x, 0.9x, 1.0x, 1.1x, 1.2x` (mặc định `1.0x`).
- [x] Có nút `-` / `+` để giảm/tăng từng nấc `0.1x` (tự khóa ở biên `0.5x` và `1.2x`) VÀ menu popup chọn trực tiếp bất kỳ mức nào trong 8 mức giống YouTube.
- [x] Khi đổi tốc độ trên thanh điều khiển trong lúc bài đang phát, tốc độ mới được cập nhật vào `spriteManager` ngay lập tức mà không dừng bài đọc.
- [x] Cả `PhonicsKaraokeStage` (khi bấm nghe từng mẩu âm) và `PhonicsBadgeModal` đều phát âm theo đúng mức tốc độ người dùng đang chọn.

**Verification:**
- [x] Tests pass: `npm test`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Kiểm tra đóng/mở menu chọn tốc độ, bấm `- / +` trên giao diện mobile và desktop.

**Dependencies:** Task 15.3

**Files likely touched:**
- `src/components/shared/KidControlBar.tsx`
- `src/pages/KidLearningPage.tsx`
- `src/components/kid/PhonicsBadgeModal.tsx`

**Estimated scope:** Medium (3 files)

---

### Task 15.5: Viết bộ kiểm thử tự động `test/playback_speed_youtube.test.js` & Nghiệm thu tổng thể

**Description:** Viết bộ unit & integration test tự động kiểm tra toàn diện 8 mức tốc độ (`0.5x` $\to$ `1.2x`), độ mượt không nổ/rè của thuật toán WSOLA 2.0 trên các mẩu âm thực tế trong kho gốc, giới hạn bộ nhớ LRU cache, cơ chế đổi tốc độ live khi đang đọc, và danh sách 8 mức tốc độ trên UI.

**Acceptance criteria:**
- [x] Kiểm thử tự động toàn bộ 8 mức `0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2` về tỷ lệ thời lượng, bảo toàn tần số pitch, không có bước nhảy biên độ gây rè/nổ, và 0-clamp ở hai đầu.
- [x] Kiểm thử `calculateInterWordGap` và `calculateSilencePadding` giảm dần đều đặn từ `0.5x` đến `1.2x`.
- [x] Kiểm thử đổi tốc độ live (`setSpeed`) trong lúc chuỗi đang phát.
- [x] Toàn bộ test suites trong dự án PASS 100% và `npm run build` thành công 0 lỗi.

**Verification:**
- [x] Tests pass: `node --experimental-strip-types --test test/playback_speed_youtube.test.js` và `npm test`
- [x] Build succeeds: `npm run build`
- [x] Manual check: Nghe thử bài đọc ở các mức `0.5x`, `0.6x`, `0.8x`, `1.0x`, `1.2x`.

**Dependencies:** Task 15.1, Task 15.2, Task 15.3, Task 15.4

**Files likely touched:**
- `test/playback_speed_youtube.test.js`

**Estimated scope:** Small (1 file)

---

### ── Checkpoint 15B: Hoàn Tất Hệ Thống Tốc Độ Đọc Mượt Như YouTube [ĐÃ HOÀN TẤT XUẤT SẮC] ──
- [x] All acceptance criteria met across Tasks 15.1 – 15.5
- [x] 100% unit & acoustic tests pass (147/147 tests)
- [x] Ready for user review
- [ ] 100% unit & acoustic tests pass
- [ ] Ready for user review


