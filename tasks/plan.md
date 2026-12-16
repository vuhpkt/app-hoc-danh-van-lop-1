> **Kế hoạch hiện hành (2026-11-20):** [Kế hoạch tái cấu trúc nền tảng, Khay ghép vần & Font Mali](#kế-hoạch-tái-cấu-trúc-nền-tảng-khay-ghép-vần--font-mali). Các mục Phase A/B và đơn giản hóa bên dưới lưu lại lịch sử các đợt chuyển đổi trước.

# Implementation Plan: Thay Thế Toàn Bộ Âm Thanh Sang Bộ `vietsyllables.com` (Phase A + Phase B)

> Bản đang xem xét là [kế hoạch đơn giản hóa sau phản biện](#kế-hoạch-đơn-giản-hóa-toàn-bộ-mã-nguồn). Các mục Phase A/B bên dưới ghi lại quá trình chuyển đổi trước đây.

> **Nhiệm vụ chi tiết:** [tasks/todo.md](file:///d:/Workspace/web_apps/app_hoc_danh_van/tasks/todo.md)<br>
> **Đặc tả Preload Offline:** [docs/ideas/offline-audio-preload.md](file:///d:/Workspace/web_apps/app_hoc_danh_van/docs/ideas/offline-audio-preload.md)<br>
> **Nguồn âm thanh mới:** `vietsyllables-audio/vb_northern_hn_female_nh/` (12.086 file `.mp3`, **76.593.953 bytes** = 73.05 MiB / 76.59 MB, 44.1kHz mono 56kbps)<br>
> **Đã qua 2 vòng phản biện chéo (`/doubt-driven-development` + Codex CLI `gpt-6.1-sol`):** Vòng 1 (16 findings) & Vòng 2 (11 findings) đã được đối soát và tích hợp.

---

## 1. Overview (Tổng Quan Mục Tiêu)

Chuyển đổi toàn bộ hệ thống âm thanh của ứng dụng Học Đánh Vần Tiếng Việt Lớp 1 từ bộ mẫu Zalo TTS cũ (`raw-audio/`, 282 mục) sang bộ âm thanh giọng đọc từ `vietsyllables.com` (`vb_northern_hn_female_nh`, 12.086 âm tiết), giữ nguyên chất lượng MP3 gốc và hỗ trợ tải trọn gói offline trước khi vào app.

---

## 2. Architecture Decisions (Đã Hiệu Chỉnh Qua 2 Vòng Phản Biện)

1. **Nguồn Mastering, Fail-Fast & Sửa Lỗi `manifest.json` (Phase A):**
   - Task A1 xóa bản Zalo cũ khỏi `raw-audio/` & `raw-audio-backup/`, sửa `van__u_horn_p` $\to$ `"ứp"` và `van__ui_horn_i` $\to$ `"ươi"`, nạp nguồn `vietsyllables` mới vào `raw-audio-backup/` (gồm `choè` $\to$ `tu__choe`, `ngang` $\to$ `thanh__ngang`, `á` $\to$ `van__a_breve`, `ớ` $\to$ `van__a_hat`, `yêu/yêm/yên/yêng` $\to$ `iêu/iêm/iên/iêng`, `yếp/yết/yếc` $\to$ `iếp/iết/iếc`).
   - `master-audio-dataset.js` & `build-audio-sprite.js` bắt buộc **fail-fast (`process.exit(1)`)** nếu thiếu bất kỳ file nào trong `manifest.json` (tuyệt đối không đọc lại file cũ còn sót trong `raw-audio/`).
2. **Hợp Đồng Runtime Cho Key Pending & Bước 3 Vần Khép Tắc (Phase A & B):**
   - Xuất danh sách `PENDING_KEYS` (~13 vần thiếu thực tế như `iê`, `uô`, `ươ`, `ya`, `ưm`, `ưn`, `uên`, `eng`, `êng`, `éc`, `ếc`, `tu__lop_ngang`...) cho runtime.
   - `LessonAudioSyncer.isWordAvailable()` bắt buộc kiểm tra **có byte/clip phát được thực sự** (`clipBuffers`/`audioMap`/`audio_packs`), không coi `resolveSpriteKey() !== null` là đã có âm thanh.
   - Tách rõ **vai trò từng bước phát âm** (metadata step trong `generateSpellingFormula()` / `AudioSpritePlayer`): với bước 3 trung gian của từ vần tắc ngoài sprite (`đẹp` $\to$ `đep`) hoặc key thuộc `PENDING_KEYS`, **im lặng/chỉ highlight thẻ** (không gửi lên Zalo và **không** rơi xuống `playSyntheticTone()` beep 440Hz).
3. **Đóng Gói 28 Chunked Packs, Build-Time Hash Discovery & CI/Deploy (Phase B):**
   - Đặt tên pack thuần ASCII (`empty`, `dd`, `b`...) kèm hash/version (`public/audio/packs/v1/pack_<ascii>.<hash>.bin`, `public/audio/syllables-index.<hash>.json`).
   - Script đóng gói tự sinh module `src/core/audio/generatedPackManifest.ts` chứa tên file index/packs có hash và tổng dung lượng chính xác (`totalBytes`, tính từ index thay vì hardcode `73.1 MB`) để `AudioBundleLoader` và Service Worker dùng chung 1 nguồn sự thật.
   - **Phân phối packs khi `.gitignore` (Đã chốt):** Lưu 28 packs + `syllables-index.<hash>.json` trên **GitHub Release** (hoặc R2); `.github/workflows/deploy.yml` và script prebuild của Vercel tự tải packs vào `public/audio/packs/` trước `npm run build` để host same-origin. Fail build ngay nếu thiếu packs.
4. **Offline App Shell PWA & Đồng Bộ Preload Gate (Phase B):**
   - Cài `vite-plugin-pwa` precache App Shell (HTML/JS/CSS), `audio-map.json`, `sprite-main.mp3/.webm`, `syllables-index.<hash>.json` (chú ý cấu hình URL matching khớp `?v=${SPRITE_VERSION}` trong `SpriteManager.loadSprite()` hoặc bỏ `?v=` khi đã có PWA revision).
   - **Preload Gate chỉ mở khóa khi ĐỒNG THỜI đạt:** (a) 100% 28 packs được verify `Content-Type` + `SHA-256` + `byteLength` và commit vào IndexedDB, **VÀ** (b) Service Worker sẵn sàng/activated (nếu SW lỗi vẫn báo rõ trên gate).
5. **An Toàn IndexedDB Upgrade (`DB_VERSION = 2`), Thu Hồi Quota, RAM iPad & Cách 1 (Phase B):**
   - Nâng `DB_VERSION = 2` để tạo object store `audio_packs`, xử lý `onblocked` & `db.onversionchange` (tránh treo gate khi mở nhiều tab), chờ `tx.oncomplete` (không dùng `memoryFallback`), báo rõ `QuotaExceededError`.
   - **Thu hồi pack cũ trước khi tải version mới:** Xóa sạch các pack của `AUDIO_PACK_VERSION` cũ (và xóa `v_synced_v4_*` trong `audio_clips`) **trước** khi ghi thế hệ mới để máy chỉ còn ~80–100 MiB trống không bị kẹt lỗi hết dung lượng (`2 × 73 MiB`).
   - **Áp dụng Cách 1 (Đã chốt):** Phase A tạm giữ `tu__*` trong `sprite-main` để Checkpoint A chạy đủ 4 bài SGK; sang Phase B, tách vai trò rõ ràng: **Master Sprite chỉ giữ âm đầu + vần + dấu thanh** cho đánh vần từng bước, còn **mọi tiếng hoàn chỉnh** (gồm cả ~92 từ SGK lẫn từ mới, kể cả khi `playFluentWord` / đọc câu) đều decode on-demand **MP3 gốc 44.1kHz** từ 28 packs vào `dynamicBuffers` có **LRU cap (~100 clips)**, chuẩn hóa dấu cũ $\leftrightarrow$ mới (`hòa` $\leftrightarrow$ `hoà`), phân biệt vần mở/tắc trong DSP.

---

# Kế hoạch đơn giản hóa toàn bộ mã nguồn

Trạng thái **đã triển khai trong workspace**. Theo lựa chọn thử nghiệm mới, bản build dùng trực tiếp MP3 gốc trong 28 gói VietSyllables. 177 khóa đánh vần trỏ đến các tiếng trong kho. Xem kết quả cuối danh sách việc.

## Mục tiêu và phạm vi

Đơn giản hóa kiến trúc để có thể giải thích qua một luồng chính: người dùng chọn hoặc nhập bài, bộ ngữ âm tạo các bước, trình phát tra mẫu trong kho VietSyllables rồi báo vị trí cho giao diện. Rà cả mã giao diện, ngữ âm, phát âm, lưu trữ, script dữ liệu, cấu hình build, kiểm thử và tài liệu kỹ thuật.

Giữ bài mẫu, nhập/dán và mở lại bài đã lưu, đọc trơn, đánh vần từng bước, tô sáng theo bài, dừng/đọc lại, tám mức tốc độ, bảng chữ cái, 11 âm ghép và khả năng học ngoại tuyến sau lần chuẩn bị đầu. Kiểm tra chức năng qua các điểm vào thực tế. Khay ghép vần và thẻ vần hiện có mã trong repo nhưng không có đường vào qua `App.tsx` và hai trang đang được render. Xác nhận mục đích trước khi dọn hai phần này. Nếu đây là tính năng nhóm đã cam kết cho bản thi, đưa việc khôi phục điểm vào thành hạng mục riêng để duyệt.

Bỏ OCR trong trình duyệt và Zalo TTS, kể cả các nút, cấu hình và nhánh dự phòng phụ thuộc vào chúng. API lấy bài từ ảnh là bước sau khi có nguồn và hợp đồng dữ liệu. Luồng nhập văn bản chỉ cần giữ một cách nhận tiêu đề và văn bản để API sau này có thể dùng chung.

## Kiến trúc đích

```text
Bài mẫu hoặc văn bản dán
             ↓
Tách văn bản và phân tích ngữ âm
             ↓
Danh sách tiếng và bước đánh vần
             ↓
Một bộ phát Web Audio ─────→ vị trí tiếng và bước trên giao diện
             ↑
Một chỉ mục và một kho MP3 VietSyllables trên thiết bị
```

- **Giao diện.** Giữ hai màn hình công khai. Dùng một luồng chọn hoặc nạp bài và một nguồn dữ liệu bài hiện tại. Chỉ giữ trạng thái giao diện cần cho vị trí tô sáng, chế độ đọc, tốc độ và tiến trình thực sự. Dùng cùng đối tượng bài học và khóa lưu hiện tại để mở được bài người dùng đã lưu trước đó, kể cả bài từ ảnh vượt giới hạn nhập văn bản hiện tại.
- **Ngữ âm.** Giữ các quy tắc đã kiểm thử. Một nơi quyết định vai trò âm đầu, vần, thanh, bước ghép và tiếng hoàn chỉnh. Tra mẫu theo cả vai trò và chữ. Ví dụ, thẻ âm đầu `tr` tra `trờ`. Bí danh `hoc → hóc` chỉ dùng ở bước trung gian của `học`, khi quy tắc và phép nghe xác nhận cách đó. Tiếng hoàn chỉnh giữ dấu gốc, hỗ trợ hai cách đặt dấu như `hòa` và `hoà`. Kiểm tra trường hợp cùng chữ có vai trò khác nhau, ví dụ `gi`.
- **Phát âm.** Dùng một luồng cho từ, bước đơn, cả bài và thẻ chữ cái. Giữ một AudioContext, khoảng nghỉ theo dấu câu, bộ đệm hữu hạn và phần WSOLA đang dùng. Chỉ lượt đang hoạt động được phát, tô sáng hoặc báo hoàn tất. Dừng, bấm nhanh, đổi bài, đổi chế độ hay chuyển màn hình phải vô hiệu hóa kết quả tải hoặc giải mã đang chờ của lượt trước. Tốc độ đổi trong khi đọc được áp dụng theo hành vi hiện tại. Kiểm tra lần bấm phát đầu tiên sau khi mở lại bản ngoại tuyến.
- **Lưu trữ.** Giữ dữ liệu nén trong IndexedDB, chỉ giải mã đoạn cần phát. Một bản app phải dùng đúng cặp chỉ mục và dữ liệu. Kiểm tra cả tệp giao diện và chỉ mục thực sự mở được ngoại tuyến trước khi báo đã sẵn sàng.
- **Tiếng không có mẫu.** Giữ văn bản, công thức và vị trí trong bài. Bỏ qua bước được đánh dấu im lặng hoặc đang chờ mẫu. Tiếng ngoài kho vẫn hiện trong bài và trình tự phát tiếp tục. Lỗi tải, lưu hoặc giải mã có thông báo riêng. Giữ hiệu ứng phản hồi thao tác. Sau khi gỡ Zalo, các tiếng ngoài VietSyllables từng đọc bằng clip Zalo lưu cục bộ sẽ chỉ còn chữ và công thức. Kiểm tra cả bài cũ có clip như vậy và bài mới chưa từng có clip.

## So sánh cách đóng gói

| Cách | Lợi ích | Cần kiểm tra |
|---|---|---|
| Một tệp dữ liệu MP3 nối tiếp và một JSON chỉ mục | Cách giải thích ngắn nhất. Chỉ mục ánh xạ tên mẫu hoặc âm tiết tới vị trí và độ dài. Có thể dùng chung đoạn dữ liệu gốc cho các bí danh. | Tải khoảng 73,05 MiB, lỗi giữa chừng có thể phải tải lại tệp. Đo RAM và thời gian chuẩn bị trên máy thi. Kiểm tra host phục vụ đúng tệp và kiểm tra tải, lưu, đọc theo byte. |
| Một kho chia thành số ít gói đồng dạng và một JSON | Chia lượt tải, lỗi chỉ ảnh hưởng một phần. Vẫn cùng nguồn, cùng định dạng và cùng mã tra. | Cần thêm mã xác định gói, quản lý tiến trình theo gói. Chỉ chọn số phần đã chứng minh cần thiết sau phép thử. |
| 28 gói hiện tại qua một cơ chế tra | Tái sử dụng dữ liệu đã phân phối, cho phép kiểm tra việc thu gọn mã phát trước khi đổi định dạng lưu trữ. | Vẫn có nhiều tệp khi phát hành. Đây là đường cơ sở và có thể là phương án phát hành nếu đổi gói chưa đem lại đủ lợi ích. |

Thử một tệp và số ít gói trên cùng dữ liệu với bản 28 gói. Có thể đọc từng đoạn MP3 theo khoảng byte để giải mã. Phép đo phải bao gồm cả tải và xác minh toàn gói, vì đây có thể là nơi tốn RAM nhất. So thời gian đến khi đọc được tiếng đầu, RAM và dung lượng lưu cao nhất, lượng dữ liệu tải lại sau lỗi, mức thay đổi ở mã nguồn và cách phát hành. Đo trên máy/trình duyệt dùng để demo và kiểm tra tệp qua đích triển khai thực tế. Chọn phương án ít mã và ít bước vận hành nhất trong số các phương án đạt bài thử âm học, cài mới và nâng cấp ngoại tuyến. Nếu chưa có số liệu cho máy thi hoặc đích triển khai, dùng bộ gói đã xác minh làm mốc và để quyết định đổi cách đóng gói mở. [Chuẩn File API](https://w3c.github.io/FileAPI/#slice-method-algo) · [Chuẩn Web Audio](https://webaudio.github.io/web-audio-api/#dom-baseaudiocontext-decodeaudiodata)

Giữ mục tiêu cài toàn bộ 12.086 tiếng để học ngoại tuyến. Đo riêng tác động của màn tải chặn toàn app. Nếu màn này gây khó khi cài mới, so với cách cho vào xem bài và báo rõ trạng thái âm thanh trong lúc tải một kho duy nhất. Gói lõi tải riêng và kho đầy đủ tải sau là một lựa chọn thay đổi hành vi sản phẩm, cần quyết định riêng nếu số đo cho thấy đáng làm.

## Chất lượng mẫu đọc và chuyển phiên bản

- **Chất lượng mẫu.** Cả 177 khóa đang phát tra được trong kho nguồn qua các ngoại lệ từ script đồng bộ. Có 13 khóa đang chờ mẫu. Phép đo PCM trong lượt rà này cho thấy 10 mẫu nhạy cảm đều ngắn và nhỏ hơn ngưỡng của bài kiểm tra mastering khi dùng MP3 gốc. Ví dụ phần nghe được của `óc` giảm từ 262 ms xuống 129 ms, mức đỉnh PCM từ 0,860 xuống 0,563. Lấy chất lượng mẫu đã xử lý làm chuẩn khi chuyển kho. Chỉ dùng MP3 gốc làm bí danh khi vượt qua phép đối chiếu âm học và nghe thử. Đóng chung các mẫu thành phần cần xử lý với các tiếng MP3 qua cùng chỉ mục. Chỉ xóa Sprite sau khi phát qua kho mới đạt kiểm tra.
- **Phát hành.** Sinh chỉ mục và danh sách tệp từ cùng một lần đóng gói, dùng địa chỉ có phiên bản hoặc hash. Kiểm tra chỉ mục đúng bản, cấu trúc hợp lệ, khoảng byte nằm trong gói, độ dài và hash đúng. Chuẩn bị artifact trên nguồn tải của CI và thử bản build sạch cùng phản hồi HTTP trước khi đổi điểm gọi trong app. Dùng mã phiên bản mới khi dữ liệu đổi. Diễn tập quay lại cặp app và kho trước khi dọn bản còn phục vụ người dùng.
- **Nâng cấp ngoại tuyến.** Giữ khóa lưu bài. Dừng cách xóa gói cũ trước khi tải. Tái sử dụng gói xác minh được theo hash. Chỉ chuyển bản sau khi dữ liệu và chỉ mục đã xác minh, ghi xong và giao diện tương ứng mở được khi ngắt mạng. Khi thiếu chỗ hoặc tải đứt, giữ khả năng mở và đọc bản đã cài, thông báo để người dùng thử lại. Thử cập nhật với hai tab và rà thao tác xóa cache từ giao diện. Nếu thay định dạng cần thêm cơ chế cập nhật phức tạp, đánh giá chi phí đó vào quyết định đổi gói. Chỉ thu hồi kho cũ khi bản mới đã dùng được và các tab còn hoạt động đã thôi sử dụng bản cũ.
- Bản hiện tại có nhiều thay đổi chưa commit. Khi triển khai, so diff từng phần với trạng thái làm việc đang có và chỉ loại mã hoặc tài nguyên đã xác nhận thuộc luồng bị thay. Giữ dữ liệu đầu vào cần để tái tạo kho. Rà cả lệnh `npm`, lockfile, pipeline và tài nguyên copy sang `dist`.

## Thứ tự triển khai và mốc xác nhận

1. Ghi đường cơ sở qua hai điểm vào công khai. Gỡ OCR theo một hạng mục riêng có kiểm tra mở lại bài cũ.
2. Đối chiếu ánh xạ và chất lượng phát âm. Thử đóng gói trong thư mục tạm song song với việc chuẩn bị bộ kiểm tra build, tải và nâng cấp cho kho chung.
3. Chuyển luồng đọc trơn, đánh vần và bảng chữ cái sang một bộ phát dùng dữ liệu đã xác minh. Cập nhật kiểm thử hành vi theo mỗi luồng. Khi cả hai màn qua kiểm tra, gỡ Zalo, Sprite và mã gọi cũ.
4. Thu gọn giao diện, mô-đun ngữ âm, DSP và script còn lại theo điểm gọi thực tế. Nếu đổi cách đóng gói, thực hiện trong hạng mục riêng sau khi có số đo và kế hoạch chuyển phiên bản đạt điều kiện.
5. Build từ checkout sạch, kiểm tra cài mới và nâng cấp ngoại tuyến, rồi đồng bộ mô tả kỹ thuật với bản cuối.

Nghiệm thu bằng cả bài thử giao diện và rà mã. Ghi cụ thể các mô-đun, phụ thuộc, lệnh và đường gọi đã hợp nhất hoặc gỡ. Người đọc mã có thể lần theo một đường từ bài nhập đến công thức và âm phát ra ở hai màn công khai. Bài cũ mở lại được. Bản đã cài phát được khi ngắt mạng, kể cả sau một lần cập nhật thất bại. Ở lần kiểm tra đường cơ sở trước, 50 ca tập trung đạt và một ca tải archive trong bộ test đầy đủ gặp lỗi kết nối localhost trong sandbox. Chạy lại và ghi rõ điều kiện của lần nghiệm thu.

Danh sách việc và điều kiện nghiệm thu nằm ở phần **Đơn giản hóa toàn bộ mã nguồn** trong `tasks/todo.md`.


---

# Kế hoạch tái cấu trúc nền tảng, Khay ghép vần & Font Mali

> **Trạng thái:** Phase 1–4 đã hoàn tất và nghiệm thu cục bộ trên nhánh `chore/restructure-foundation-and-phonics-ui` (2026-11-20); Phase 5 còn mở cho khâu chuẩn bị demo & phát hành KHKT.

## Mục tiêu & Quyết định kiến trúc
- **Kho âm thanh chuẩn lâu dài:** Giữ nguyên **28 gói VietSyllables MP3 gốc** (12.086 tiếng, 76.593.953 bytes) + 1 chỉ mục + `LessonPlayer`/`AudioLibrary`; gỡ `sprite-main.*`, `audio-map.json`, `raw-audio/*.mp3` và 4 script mastering cũ (giữ `raw-audio/manifest.json`, `raw-audio/pending-rimes.json` cho test và bổ sung 13 khóa thiếu sau này).
- **Tách hồ sơ KHKT:** Gom toàn bộ `.docx`, `.pdf`, script Python và thư mục ảnh vào `khkt-docs/` (gitignored).
- **Bỏ hẳn OCR:** Chỉ giữ nhập văn bản trực tiếp và tương thích ngược bài đã lưu trong `localStorage`.
- **Nối lại Bảng Vần & Khay Ghép Vần:** Giữ top nav 2 nút (`Bé Đọc` | `Bảng Chữ Cái`); nối `RimeCard` và `SoundBlendingTray` thành tab con trong `Bảng Chữ Cái` (`29 Chữ Cái` | `11 Âm Ghép` | `Bảng Vần` | `Khay Ghép Vần`).
- **Font `Mali` self-hosted offline:** Nạp `.woff2` (`400/500/600/700`) qua `@fontsource/mali` (bộ `vietnamese` + `latin`), precache offline qua Workbox (`src/sw.ts`).
- **Backlog kế hoạch cũ:** Gom phần thẩm âm Safari/iPad, kiểm thử host thật (nâng cấp 2 tab, `QuotaExceededError`, rollback) và 13 khóa thiếu / 10 mẫu ngắn vào Phase 5 để thực hiện trước khi mang đi demo KHKT.

## Lộ trình theo Phase
1. **Phase 1 (Tasks 1–2):** Tạo nhánh ngắn ngày, tách `khkt-docs/`, gỡ tracking `*.tsbuildinfo`, xóa tàn dư Sprite/Zalo/script cũ.
2. **Phase 2 (Tasks 3–5):** Tạo `AGENTS.md`, chốt sổ `tasks/plan.md` & `tasks/todo.md`, thêm `ADR-006` & `ADR-007` (supersede `ADR-001..003`), đồng bộ `SPEC.md` (v3.0.0) & `docs/architecture.md`.
3. **Phase 3 (Tasks 6–7):** Nối `RimeCard` (`Bảng Vần`) và `SoundBlendingTray` (`Khay Ghép Vần`) vào `AlphabetLearningPage.tsx` theo TDD.
4. **Phase 4 (Tasks 8–9):** Tích hợp font `Mali` self-hosted offline và kiểm chứng runtime/Cold-Reload offline trên `npm run preview`.
5. **Phase 5 (Tasks 10–12 — Hậu tái cấu trúc / Trước demo KHKT):** Thẩm âm Safari/iPad/máy thi, kiểm chứng deploy & nâng cấp 2 tab trên host thật, và bổ sung 13 khóa thiếu / rà 10 mẫu ngắn nếu cần.

## Phase 6: Đọc Nối Tiếp Từ Vị Trí Từ Đang Chọn & Tự Động Cập Nhật Service Worker

- **Mục tiêu:**
  1. Tự động kích hoạt Service Worker bản mới (`autoUpdate`, `skipWaiting`, `clients.claim()`, reload khi `controllerchange` có controller cũ) để không bị kẹt cache cũ.
  2. Hỗ trợ bấm *"Đọc cho bé nghe"* tiếp tục từ vị trí từ vừa click (`k + 1`, quay vòng ở cuối bài) hoặc từ vị trí vừa bấm *"Dừng lại"* trong cả 2 chế độ **Đánh vần** và **Đọc trơn**; nút `↺ Đọc lại từ đầu` và chọn bài mới đặt lại về đầu bài.
- **Nhiệm vụ:** Tasks 13–16 (theo dõi trạng thái trong `tasks/todo.md`).

## Phase 7: Tối Giản Trực Quan Đánh Vần Chuẩn SGK Kết Nối Tri Thức & Sửa Tiếng Click Modal

- **Mục tiêu:**
  1. Ở chế độ **Đọc trơn**, single-click giữ vị trí và phát âm từ; double-click mới mở `PhonicsBadgeModal`.
  2. Chuẩn hóa hiển thị dấu thanh bằng ký hiệu SVG nét to rõ (`ToneMarkGlyph`) thay cho chữ (`sắc / huyền / hỏi / ngã / nặng`), bỏ nhãn phụ nhỏ (`âm đầu`, `vần`, `tiếng`, `từ đọc`) trên `PhonicsKaraokeStage` và bỏ khung giải thích quy tắc trong `PhonicsBadgeModal` (giữ 3 ô pastel kèm 3 tiêu đề `Âm đầu`, `Vần`, `Thanh`).
  3. Gỡ bỏ tiếng tích (`audioManager.playClickSound()`) trước khi phát âm trong `PhonicsBadgeModal`.
- **Nhiệm vụ:** Tasks 17–20 (theo dõi trạng thái trong `tasks/todo.md`).
