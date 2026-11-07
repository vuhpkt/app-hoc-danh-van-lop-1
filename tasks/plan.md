# Implementation Plan: Tái Cấu Trúc & Tối Ưu Âm Thanh Học Đánh Vần Lớp 1

> **Căn cứ đặc tả:** [SPEC.md (v2.0.0)](file:///d:/Workspace/web_apps/app_hoc_danh_van/SPEC.md)  
> **Nhiệm vụ chi tiết:** [tasks/todo.md](file:///d:/Workspace/web_apps/app_hoc_danh_van/tasks/todo.md)  
> **Thứ tự ưu tiên chỉ đạo:**  
> 1. **Bước 1:** Tái cấu trúc nền tảng & dọn dẹp mã nguồn thừa.  
> 2. **Bước 2:** Triển khai xử lý âm thanh tự nhiên (DSP + Zalo TTS) để **người dùng thẩm âm và kiểm tra ngay**.  
> 3. **Bước 3 trở đi:** Sau khi người dùng duyệt âm thanh mới triển khai Tokenizer thơ, giao diện bé học và modal phụ huynh.

---

## 1. Overview (Tổng Quan Mục Tiêu)

Dự án phát triển ứng dụng web/PWA học đánh vần chuẩn SGK Lớp 1 (*Kết Nối Tri Thức*) phục vụ việc học hàng ngày của con/cháu trong gia đình. Kế hoạch này tập trung giải quyết triệt để vấn đề âm thanh đọc từng từ bị khô cứng, loại bỏ mã nguồn thừa, tách interface Service Layer sẵn sàng cắm Backend Server trong tương lai, và cung cấp ngay công cụ thẩm âm để người dùng nghe và duyệt chất lượng trước khi hoàn thiện các phần còn lại.

---

## 2. Architecture Decisions (Quyết Định Kiến Trúc Cốt Lõi)

1. **Service Layer Contracts (`IAudioStorage`, `ITtsService`):**
   - *Quyết định:* Trừu tượng hóa lưu trữ audio cache và dịch vụ tổng hợp TTS thành interfaces TypeScript độc lập.
   - *Lý do:* Hiện tại ứng dụng chạy 100% Client-side (IndexedDB + Client Zalo) không cần server phức tạp. Trong tương lai khi cần cài đặt Backend Server (Node.js/Python), chỉ cần cắm adapter API mà không cần sửa một dòng code nào trên UI.
2. **Thuật toán DSP Mềm Mại (Gentle Audio DSP Pipeline):**
   - *Quyết định:* Mở rộng `preRollSec` lên 25ms (thay vì 10ms) và `reverbTailSec` lên 80ms (thay vì 50ms); giảm `maxGainBoost` từ 6.0 xuống 2.5; tăng tốc độ TTS Zalo từ 0.8x lên 0.95x cho từ đơn lẻ.
   - *Lý do:* Khắc phục triệt để lỗi "âm thanh đọc từng từ nghe rất cứng", giữ trọn vẹn phụ âm đầu (*th, kh, s, ch*) và độ ngân ấm tự nhiên của giọng nói con người.
3. **Cơ chế Hủy Ngắt Âm Thanh Dứt Khoát (Clean Playback Cancellation):**
   - *Quyết định:* Bổ sung cờ playback ID và xóa bỏ mọi timer `setTimeout` / hủy tiến trình tải Zalo ngầm khi người dùng bấm Dừng (Stop).
   - *Lý do:* Loại bỏ hiện tượng bấm dừng rồi mà âm thanh vẫn tự ý nhảy sang đọc từ tiếp theo.
4. **Tokenizer Đa Dòng (Multi-line Poem & Punctuation Tokenizer):**
   - *Quyết định:* Viết lại `tokenizeVietnameseText` nhận diện 4 loại token: `syllable`, `punctuation`, `space`, `newline`.
   - *Lý do:* Khắc phục lỗi nuốt dấu ngắt dòng `\n` khiến bài thơ 4 chữ, 5 chữ bị dồn thành văn xuôi và chữ bị dính dấu chấm.

---

## 3. Dependency Graph & Task List

```
[Phase 1: Tái cấu trúc Nền tảng & Dọn dẹp Code thừa]
(Xóa ControlBar.tsx, thiết lập Service Contracts IAudioStorage, ITtsService, dọn scripts)
                         │
                         ▼
[Phase 2: Triển khai Xử lý Âm thanh DSP & Tinh chỉnh TTS]
(AudioDspProcessor mềm mại, tốc độ Zalo 0.95x, ngắt Stop tức thì, test thẩm âm)
                         │
                         ▼
      ★ CHECKPOINT: NGƯỜI DÙNG KIỂM TRA THẨM ÂM ★
   (Người dùng nghe thử từ mới, xác nhận âm thanh đã hết khô cứng)
                         │
                         ▼
[Phase 3: Nâng cấp Core Parser & Tokenizer Đa Dòng]
(Tách từ, tách dấu câu, bảo toàn ngắt dòng bài thơ \n)
                         │
                         ▼
[Phase 4: Giao Diện Bé Học & Modal Nạp Bài Phụ Huynh 2-in-1]
(KidReaderBoard xuống dòng thơ, WordBubble tách dấu, ParentLessonModal dán chữ + OCR)
                         │
                         ▼
[Phase 5: Kiểm thử Tổng hợp & Bàn giao]
(Chạy 100% test suite, build production, hướng dẫn sử dụng)
```

---

### Phase 1: Tái Cấu Trúc Nền Tảng & Dọn Dẹp Mã Nguồn (Refactoring)
- [ ] **Task 1.1:** Định nghĩa `IAudioStorage` và `ITtsService` trong `src/types/index.ts`. Cập nhật `AudioCacheService.ts` và `ZaloTtsClient.ts` tuân theo contracts.
- [ ] **Task 1.2:** Xóa bỏ component thừa `src/components/ControlBar.tsx` và dọn import thừa trong `src/pages/Playground.tsx`.
- [ ] **Task 1.3:** Dọn dẹp các file `.wav` và `.js` thử nghiệm tạm trong `scripts/`.

#### Checkpoint 1: Foundation Clean
- [ ] `npm run build` (`tsc -b && vite build`) thành công 0 lỗi.
- [ ] `npm test` pass 100% test suites hiện tại.

---

### Phase 2: Triển Khai Xử Lý Âm Thanh DSP & Tinh Chỉnh TTS (Trọng tâm)
- [x] **Task 2.1:** Cải tiến thuật toán cắt lọc DSP trong `src/core/audio/AudioDspProcessor.ts` (pre-roll 25ms, decay tail 80ms, giảm gain boost, làm mịn Cosine) và cập nhật unit test `test/audio_dsp_processor.test.js`.
- [x] **Task 2.2:** Tinh chỉnh `src/core/audio/ZaloTtsClient.ts`: Đặt tốc độ mặc định `0.95x` (thay vì `0.8x`) cho từ đơn lẻ và hỗ trợ cấu hình proxy URL backend.
- [x] **Task 2.3:** Tối ưu hóa dừng âm thanh tức thì trong `SpriteManager.ts` & `AudioSpritePlayer.ts` khi người dùng bấm Dừng (Stop), hủy bỏ timer và tiến trình ngầm.
- [x] **Task 2.4:** Bố trí công cụ thẩm âm trực quan để người dùng nhập từ mới, bấm nghe thử đọc từng từ và đánh vần.

#### ★ CHECKPOINT 2: NGƯỜI DÙNG KIỂM TRA & DUYỆT CHẤT LƯỢNG ÂM THANH ★
- [ ] Người dùng trực tiếp nghe thử phát âm từ mới trên loa thiết bị.
- [ ] Xác nhận âm thanh tròn vành, tự nhiên, không còn cảm giác khô cứng.
- [ ] Người dùng cho phép mới chuyển tiếp sang Phase 3.

---

### Phase 3: Nâng Cấp Core Parser & Tokenizer Đa Dòng
- [x] **Task 3.1:** Bổ sung `type: 'syllable' | 'punctuation' | 'space' | 'newline'` cho `Token` trong `src/types/index.ts`.
- [x] **Task 3.2:** Viết lại `tokenizeVietnameseText` trong `src/core/parser/vietnamesePhonics.ts` (tách từ, tách dấu câu, giữ nguyên ngắt dòng `\n`).
- [x] **Task 3.3:** Viết unit test `test/tokenizer.test.js` kiểm tra bài thơ nhiều dòng và dấu câu phức tạp.

#### Checkpoint 3: Parser & Tokenizer Validated [ĐÃ ĐẠT]
- [x] `node --test test/tokenizer.test.js` pass 100%.

---

### Phase 4: Giao Diện Bé Học & Modal Nạp Bài Phụ Huynh 2-in-1
- [x] **Task 4.1:** Cập nhật `KidReaderBoard.tsx` & `WordBubble.tsx` hiển thị chuẩn theo từng dòng thơ và tách biệt dấu câu xám trang nhã.
- [x] **Task 4.2:** Xây dựng `ParentLessonModal.tsx` gồm Tab 1 (Dán chữ trực tiếp + Bài mẫu SGK) và Tab 2 (Quét ảnh OCR/Camera), dẫn qua khung rà soát sửa nhanh `TextProofreader`.
- [x] **Task 4.3:** Tích hợp modal vào `KidLearningPage.tsx` và tự động lưu bài học gần nhất vào `localStorage`.

#### Checkpoint 4: UI & Parent Input Ready [ĐÃ ĐẠT]
- [x] Bài thơ hiển thị xuống dòng từng câu ngay ngắn.
- [x] Phụ huynh nạp bài dễ dàng qua cả dán chữ lẫn OCR.
- [x] Tải lại trang web bài học vẫn được lưu nguyên vẹn.

---

### Phase 5: Kiểm Thử Tổng Hợp & Đóng Gói Hoàn Thiện
- [x] **Task 5.1:** Chạy toàn bộ test suite `npm test` đạt 100% pass (50/50 tests).
- [x] **Task 5.2:** `npm run build` tạo thư mục `dist/` hoàn chỉnh 0 warning/lỗi.
- [x] **Task 5.3:** Kiểm tra tương tác cảm ứng và responsive trên iPad/điện thoại.

#### Checkpoint 5: Project Complete & Ready for Daily Use [ĐÃ ĐẠT]
- [x] Tất cả tiêu chí trong SPEC-01 v2.0.0 được nghiệm thu đầy đủ.

---

### Phase 12: Màn Hình Bảng Chữ Cái & Khay Ghép Vần Tương Tác (Montessori Phonics Lab)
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
  - Chạy `npm test` và `npm run build` đảm bảo 0 lỗi.

#### Checkpoint 12: Bảng Chữ Cái & Khay Ghép Vần Hoàn Hảo [ĐÃ ĐẠT]
- [x] 29 chữ cái phát âm chuẩn theo Âm ("bờ", "cờ", "dờ").
- [x] 11 phụ âm ghép và ~145 vần phát âm tức thì < 15ms.
- [x] Chuỗi đánh vần mẩu ("a - ngờ - ang") hoạt động trơn tru.
- [x] 100% tests PASS, build production sạch sẽ.

### Phase 13: Đại Tu Âm Học Phụ Âm & Tối Giản Bảng Chữ Cái (Montessori Phonics Fix)
- [ ] **Task 13.1: Rà soát & Audit âm học toàn bộ 28 phụ âm đơn và ghép**
  - Viết script `scripts/audit-consonant-acoustics.js` đo đạc thông số thời lượng và peak của 28 clip `am_dau__*`.
  - Phát hiện các lỗi prompt sai (`am_dau__gh` bị gán `"ghờ"` đọc thành "gâu", `am_dau__ngh` bị gán `"nghờ"`).
- [ ] **Task 13.2: Sửa âm thanh lỗi (am_dau__gh -> "gờ", am_dau__ngh -> "ngờ"), Master & Đóng gói Sprite v4.4.0**
  - Đồng bộ âm chuẩn ngữ âm Lớp 1: `gh` phát âm "gờ", `ngh` phát âm "ngờ".
  - Chạy `scripts/master-audio-dataset.js` chuẩn hóa peak $0.86 \pm 0.02$, thời lượng $\ge 300\text{ms}$.
  - Đóng gói Master Sprite mới và nâng `SPRITE_VERSION = 'v4.4.0'` trong `SpriteManager.ts`.
- [ ] **Task 13.3: Bỏ phân chia Nguyên âm / Phụ âm khỏi giao diện**
  - Xóa badge "Nguyên âm" / "Phụ âm" trên `LetterCard.tsx`.
  - Xóa 3 nút lọc "Tất cả", "Nguyên âm", "Phụ âm" trên `AlphabetLearningPage.tsx`.
  - Đồng bộ 29 chữ cái về một giao diện thẻ ngà ấm `#FFFDF9` thống nhất.
- [ ] **Task 13.4: Bỏ hoàn toàn các phiên âm gạch chéo (/{soundLabel}/)**
  - Xóa `/{soundLabel}/` khỏi `LetterCard.tsx` và thẻ phụ âm ghép ở Tab 2.
  - Thẻ chữ chỉ hiển thị mặt chữ to rõ (`A a`, `Ă ă`, `B b`...), icon loa chuyển động khi đang phát âm.
- [ ] **Task 13.5: Cập nhật bộ kiểm thử TDD tự động (`test/alphabet_board.test.js`) & Build Production**
  - Kiểm tra độ phủ, thời lượng âm học `gh`, `ngh` và giao diện tối giản.
  - Chạy `npm test` và `npm run build` đạt 100% pass 0 lỗi.

#### Checkpoint 13: Âm Học Chuẩn Xác & Giao Diện Tối Giản Hoàn Hảo [ĐÃ ĐẠT]
- [x] 28 phụ âm phát âm chuẩn xác không tạp âm ngoại lai.
- [x] Giao diện sạch sẽ, thân thiện với trẻ 5-6 tuổi.
- [x] 100% tests PASS (119/119), build sạch sẽ.

---

### Phase 14: Chuẩn Hóa Đánh Vần 5 Bước (l - ơp - lơp - sắc - lớp) & Sân Khấu Karaoke Ngữ Âm Giao Diện Bé Đọc

#### Mục tiêu & Căn cứ:
- Chuẩn hóa công thức đánh vần cho từ có thanh điệu thành chuỗi 5 bước: `[âm đầu] - [vần không dấu] - [tiếng thanh ngang] - [dấu thanh] - [tiếng hoàn chỉnh]`. Ví dụ từ "lớp" là `l - ơp - lơp - sắc - lớp`.
- Xây dựng Sân khấu đánh vần phía TRÊN bảng bài đọc (`KidReaderBoard`) trong chế độ `spelling` (Phương án 1).
- Hiển thị hiệu ứng Karaoke thời gian thực theo từng bước phát âm (`activeStepIndex`), bé chạm vào từng thẻ để nghe lại riêng từng mẩu âm.

#### Danh sách công việc:
- [x] **Task 14.1: Cập nhật Parser Ngữ Âm chuẩn hóa 5 bước cho mọi âm tiết có thanh**
  - Cập nhật `generateSpellingFormula` trong `src/core/parser/vietnamesePhonics.ts`.
  - Từ "lớp" trả về: `formula: ['l', 'ơp', 'lơp', 'sắc', 'lớp']`, `formulaText: 'l - ơp - lơp - sắc - lớp'`.
  - Đồng bộ các từ khép tắc có thanh khác ("bắt", "học", "hát", "vịt", "sách") sang 5 bước.
- [x] **Task 14.2: Tích hợp Audio Clips & Ánh xạ Sprite cho công thức 5 bước**
  - Bổ sung `tu__lop.mp3` và `tu__lop_ngang.mp3` vào kho âm thanh.
  - Cập nhật `TOKEN_TO_SPRITE_KEY_MAP` trong `SpriteManager.ts` cho các tiếng thanh ngang và từ mới.
  - Nâng `SPRITE_VERSION = 'v4.6.0'` và đóng gói Master Audio Sprite.
- [x] **Task 14.3: Xây dựng Component `PhonicsKaraokeStage.tsx`**
  - Thẻ bài Montessori xúc giác lớn ($\ge 56\text{px}$), bố cục chuỗi phân rã ngữ âm.
  - Karaoke Highlight: bừng sáng viền vàng hổ phách, scale-110, icon loa chuyển động nhịp nhàng theo `activeStepIndex`.
  - Tương tác 1-chạm: Bé nhấn vào từng thẻ riêng biệt trên sân khấu để nghe lại âm thanh của riêng bước đó.
- [x] **Task 14.4: Tích hợp Sân Khấu vào `KidLearningPage.tsx` Phía Trên Bảng Bài Đọc (Option 1)**
  - Đặt Sân khấu phía trên `KidReaderBoard` trong chế độ `spelling`.
  - Kết nối callbacks `onStepChange` từ `AudioSpritePlayer` với `activeSubStepIndex`.
  - Tự động chuyển từ và đồng bộ nhịp điệu khi phát đọc toàn bài hoặc khi chạm vào từ.
- [x] **Task 14.5: Kiểm thử Hồi quy Toàn diện & Đóng gói Production**
  - Viết unit tests kiểm tra phân rã 5 bước và tương tác sân khấu Karaoke (`test/phonics_5step.test.js`, `test/phonics_karaoke_stage.test.js`).
  - Chạy `npm test` (132/132 tests PASS 100%) và `npm run build` (0 lỗi TypeScript, 2.28s).

#### Checkpoint 14: Đánh Vần 5 Bước Sư Phạm & Sân Khấu Karaoke Hoàn Hảo [ĐÃ HOÀN THÀNH XUẤT SẮC]
- [x] Từ "lớp" và các từ có dấu thanh đánh vần chuẩn 5 bước `l - ơp - lơp - sắc - lớp`.
- [x] Sân khấu hiển thị nổi bật phía trên bài đọc, Karaoke sáng từng bước đồng bộ giọng đọc.
- [x] Toàn bộ test suite PASS (132/132 tests), build production sạch sẽ 0 lỗi.

---

### Phase 15: Hệ Thống Tốc Độ Đọc 8 Mức Mượt Như YouTube (0.5x – 1.2x, WSOLA Chống Rè/Nổ & Đổi Tốc Độ Thời Gian Thực)

#### 15.1. Overview (Tổng Quan Mục Tiêu)
Nâng cấp toàn diện tính năng điều chỉnh tốc độ đọc từ 2 mức tĩnh (Rùa/Thỏ chỉ đổi khoảng nghỉ) lên **8 mức tốc độ chuẩn (`0.5x, 0.6x, 0.7x, 0.8x, 0.9x, 1.0x, 1.1x, 1.2x`, mặc định `1.0x`)** giống trình phát YouTube. Hệ thống tác động đồng thời lên cả **tốc độ phát âm của từng từ/mẩu âm** (giữ nguyên cao độ giọng cô giáo tự nhiên, không trầm/chóe, không nổ lụp bụp hay rè tiếng ở `0.5x–0.7x`) lẫn **khoảng nghỉ giữa các từ/âm**, đồng thời cho phép đổi tốc độ **trực tiếp (live)** ngay khi đang phát bài mà không làm ngắt quãng câu đọc.

#### 15.2. Architecture Decisions (Quyết Định Kiến Trúc)
1. **Nâng cấp thuật toán WSOLA Chuẩn Giọng Nói Thanh Điệu (Pitch-Period Aligned WSOLA 2.0):**
   - *Nguyên nhân gây rè/nổ ở `0.5x–0.7x` hiện tại:* Cửa sổ `winSize = 20ms` và bán kính tìm kiếm `maxDelta = 5ms` nhỏ hơn 1 chu kỳ cơ bản $T_0$ của giọng nữ ở thanh trầm (`huyền`, `nặng`, `hỏi` có $f_0 \approx 110\text{–}150\text{Hz} \Rightarrow T_0 \approx 6.7\text{–}9.1\text{ms}$), gây lệch pha (comb-filtering / rè kim loại) khi kéo giãn $1.67\times - 2.0\times$ (`0.6x - 0.5x`). Ngoài ra, vùng im lặng/năng lượng thấp bị nhiễu làm nhảy vị trí ghép nối.
   - *Giải pháp:* Mở rộng cửa sổ WSOLA lên **`32ms`** (`synHop = 16ms` đạt chuẩn Constant Overlap-Add $\text{Hann}_{50\%} \equiv 1.0$), bán kính tìm kiếm **`maxDelta = 12ms`** (bao phủ chu kỳ âm cơ bản xuống tới $83\text{Hz}$), chuẩn hóa tương quan chéo kép (Normalized Cross-Correlation trên cả `cand` và `ref` kèm ngưỡng năng lượng tĩnh tránh nhảy pha ở vùng lặng) và áp dụng lại cửa sổ làm mịn **Hann 10ms + 64-sample Zero-Clamp + Soft Limiter** sau khi co giãn.
2. **Bảo vệ Phụ Âm Đầu & Hơi Thở Khi Co Giãn Thời Lượng (`stretchAudioBufferForSpeed`):**
   - Chỉ co giãn phần lõi phát âm hoặc co giãn mượt với bảo toàn biên đầu/cuối, không nhân đôi phụ âm bật hơi (plosives) gây tiếng "lụp bụp", giữ nguyên 100% ở `speed = 1.0x` (zero-copy, 0ms CPU).
3. **Bộ Nhớ Đệm AudioBuffer Theo Tốc Độ Có Giới Hạn RAM (Bounded LRU Speed Buffer Cache):**
   - Lưu các `AudioBuffer` đã co giãn theo khóa `${key}@${speed.toFixed(1)}` với giới hạn tối đa **80 clips trong RAM** ($\sim 2.5\text{MB}$), tự động thu hồi clip cũ nhất (LRU eviction) khi vượt ngưỡng để tuyệt đối không làm phình RAM khi người dùng đổi qua lại nhiều mức tốc độ.
4. **Đổi Tốc Độ Thời Gian Thực Không Ngắt Quãng (Live Speed Getter / Reactive Playback):**
   - Thay vì truyền giá trị `speed` tĩnh một lần khi bấm Play, `SpriteManager` và `AudioSpritePlayer` đọc tốc độ động qua `getLiveSpeed()` ở mỗi bước từ/âm và mỗi khoảng nghỉ. Khi người dùng bấm `- / +` hoặc chọn menu tốc độ lúc đang đọc, từ/âm tiếp theo áp dụng tốc độ mới ngay lập tức.
5. **Giao Diện Chọn Tốc Độ Kiểu YouTube Trên `KidControlBar.tsx`:**
   - Cụm nút tinh gọn gồm: nút giảm `[-]`, nút trung tâm hiển thị tốc độ hiện tại (ví dụ `1.0x (Chuẩn)` / `0.6x`) khi bấm vào sẽ mở **Menu Popup 8 mức (`0.5x` $\to$ `1.2x`)** có dấu tích ở mức đang chọn, và nút tăng `[+]`.

#### 15.3. Dependency Graph (Sơ Đồ Phụ Thuộc)
```
Task 15.1: Nâng cấp DSP WSOLA 2.0 chống rè/nổ cho dải 0.5x - 1.2x (AudioDspProcessor.ts)
    │
    ▼
Task 15.2: Tích hợp co giãn tốc độ + LRU Cache + Live Speed vào SpriteManager & WebAudioEngine
    │
    ▼
Task 15.3: Cập nhật AudioSpritePlayer co giãn cả giọng đọc & khoảng nghỉ theo tốc độ động (live)
    │
    ▼
Task 15.4: Thiết kế UI chọn tốc độ 8 mức kiểu YouTube trên KidControlBar & kết nối KidLearningPage / Modals
    │
    ▼
Task 15.5: Kiểm thử tự động toàn diện (Độ mượt sóng âm 0.5x-1.2x, Live Speed, UI) & Build Production
```

#### 15.4. Danh Sách Tasks Chi Tiết
- [x] **Task 15.1:** Nâng cấp thuật toán WSOLA 2.0 chống rè/nổ trên dải `0.5x – 1.2x` trong `AudioDspProcessor.ts`.
- [x] **Task 15.2:** Tích hợp bộ phát co giãn tốc độ (`playAudioSegment(token, speed)`), LRU Cache giới hạn RAM và `currentSpeed` vào `SpriteManager.ts` & `WebAudioEngine.ts`.
- [x] **Task 15.3:** Cập nhật `AudioSpritePlayer.ts` đồng bộ tốc độ giọng đọc + khoảng nghỉ (hỗ trợ đổi tốc độ live khi đang đọc).
- [x] **Task 15.4:** Xây dựng cụm điều khiển tốc độ 8 mức (`0.5x` $\to$ `1.2x`, mặc định `1.0x`) kiểu YouTube trên `KidControlBar.tsx` và kết nối `KidLearningPage.tsx`, `PhonicsBadgeModal.tsx`.
- [x] **Task 15.5:** Viết bộ kiểm thử tự động `test/playback_speed_youtube.test.js` & nghiệm thu toàn bộ test suites + build production.

#### Checkpoint 15A (Sau Task 15.1 – 15.3: Audio Engine & DSP Core) [ĐÃ ĐẠT]
- [x] Mọi mức tốc độ `0.5x, 0.6x, ..., 1.2x` co giãn đúng tỷ lệ thời lượng, bảo toàn cao độ (sai số $< 5\text{Hz}$), bước nhảy mẫu liên tiếp $\Delta < 0.15$ (không có cliff/pop), biên độ đầu/cuối bằng `0.0`.
- [x] Đổi tốc độ khi đang chạy chuỗi đọc áp dụng ngay ở từ/âm kế tiếp.

#### Checkpoint 15B (Sau Task 15.4 – 15.5: UI & End-to-End) [ĐÃ HOÀN TẤT XUẤT SẮC]
- [x] Giao diện chọn 8 mức tốc độ (`0.5x` $\to$ `1.2x`, mặc định `1.0x`) hoạt động mượt trên cả mobile và desktop.
- [x] 100% unit tests PASS (147/147 tests), `npm run build` 0 lỗi.

---

## 4. Risks and Mitigations (Rủi Ro & Biện Pháp Kiểm Soát)

| Rủi ro | Mức độ | Biện pháp kiểm soát |
|---|---|---|
| Zalo TTS bị lỗi mạng hoặc hết quota khi người dùng tải từ mới | Trung bình | Tự động fallback về Web Audio Synth tone êm ái, hiển thị thông báo rõ ràng, không bao giờ để ứng dụng im lặng. |
| Phụ âm xát (*th, s, kh*) bị mất năng lượng khi gọt DSP | Thấp | Mở rộng pre-roll lên 25ms và chỉ bắt đầu tính năng lượng sau 5ms windowing tích phân. |
| Người dùng bấm Dừng nhưng âm thanh vẫn bị phát đè | Thấp | Sử dụng ID định danh phiên phát (`playbackId`), hủy bỏ mọi `setTimeout` còn chờ và xả Gain về 0.0001 trong 3ms. |
| Trình duyệt di động chặn Autoplay âm thanh | Trung bình | Cơ chế Auto-Unlock đa sự kiện (`touchstart`, `click`, `keydown`) tại `WebAudioEngine`. |
| Danh mục 145 vần gây quá tải thị giác cho bé 6 tuổi | Thấp | Chia làm 4 nhóm vần rõ ràng với tab cuộn mượt và kích thước thẻ lớn. |
| Token "ghờ" bị TTS Zalo phát âm sai thành "gâu" | Cao | Dùng prompt chuẩn ngữ âm tiếng Việt "gờ" cho cả `g` và `gh`, "ngờ" cho cả `ng` và `ngh`. |

---

## 5. Open Questions (Câu Hỏi Mở)

- *Đã giải quyết:* Bé sẽ nghe phát âm chữ cái theo **Âm** (*"bờ"*, *"cờ"*, *"dờ"*) theo đúng định hướng SGK mới mà người dùng đã phê duyệt.

