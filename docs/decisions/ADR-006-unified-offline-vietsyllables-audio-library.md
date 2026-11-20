# ADR-006: Hợp Nhất Kho Âm Thanh Offline 28 Gói VietSyllables & WSOLA Runtime 8 Mức Tốc Độ

## Trạng Thái (Status)
**Accepted (Đã áp dụng)** — Thay thế [ADR-001](./ADR-001-master-audio-sprite-offline-first.md) và cập nhật phần đóng gói/tốc độ của [ADR-003](./ADR-003-dsp-audio-processing-and-wsola-stretching.md).

## Ngày (Date)
2026-11-20

## Bối Cảnh (Context)
Kiến trúc Master Audio Sprite (đóng gói 282 mẩu vào 1 tệp `sprite-main.mp3`) kết hợp dự phòng động qua mạng (Zalo AI TTS) bộc lộ 3 giới hạn khi mở rộng sang từ vựng tự do ngoài 4 bài SGK:
1. **Phụ thuộc mạng & API ngoài:** Gặp từ mới do phụ huynh nhập, ứng dụng phải gọi Zalo TTS (lệ thuộc kết nối, độ trễ mạng, rủi ro lỗi/giới hạn API), không đảm bảo 100% offline cho mọi bài đọc mới.
2. **Quá nhiều luồng phát & đồng bộ:** Tồn tại song song hai cơ chế (Master Sprite trong RAM + `AudioCacheService` WAV từ Zalo TTS), khiến logic tra cứu, dọn cache và quản lý trạng thái phát phức tạp.
3. **Thiếu linh hoạt tốc độ khi chạy thật:** Kéo giãn sẵn bằng FFmpeg chỉ áp dụng cho một số từ cố định trong Sprite thay vì đáp ứng đồng đều 8 mức tốc độ (`0.5x–1.2x`) theo lựa chọn của bé ngay lúc đọc.

Yêu cầu đặt ra: dùng **một kho âm thanh thống nhất chạy 100% offline** cho cả bài đọc SGK, bài tự nhập và bảng chữ cái/âm vần, bảo toàn chất lượng giọng đọc tự nhiên 44.1kHz và cho phép đổi tốc độ tức thì.

## Quyết Định (Decision)
1. **Hợp nhất về 1 kho VietSyllables 28 gói nhị phân + 1 chỉ mục JSON:**
   - Đóng gói nguyên bản **12.086 âm tiết tiếng Việt** (`76.593.953 bytes`, 44.1kHz MP3, không re-encode) thành 28 tệp đặt tên ASCII (`public/audio/packs/v1/pack_<ascii>.<hash>.bin`) và 1 chỉ mục kiểm tra hash (`public/audio/syllables-index.<hash>.json`), quản lý tập trung qua `src/core/audio/generatedPackManifest.ts`.
   - Mọi luồng học (`Bé Đọc`, `29 Chữ Cái`, `11 Âm Ghép`, `Bảng Vần`, `Khay Ghép Vần`) đều tra trực tiếp vào cùng chỉ mục và 28 gói này thông qua [`AudioLibrary.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioLibrary.ts) và [`LessonPlayer.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/LessonPlayer.ts).
2. **Preload Gate & Lưu trữ bền vững Offline-First:**
   - Lần mở đầu tiên, [`AudioBundleLoader.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioBundleLoader.ts) tải 28 gói (kiểm tra `Content-Type`, `byteLength`, `SHA-256`) vào IndexedDB v2 (`audio_packs` qua [`AudioCacheService.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioCacheService.ts)), kết hợp Service Worker (`src/sw.ts`, `vite-plugin-pwa`) precache App Shell và chỉ mục.
   - Các lần mở sau vượt qua preload gate trực tiếp từ thiết bị khi không có mạng; chỉ giải mã on-demand đoạn byte MP3 cần phát vào bộ đệm hữu hạn (`LessonPlayer.buffers` giới hạn 100 clips).
3. **Ánh xạ thành phần sư phạm & chính sách mẫu chờ:**
   - 177 khóa âm đầu/vần/thanh đang hoạt động được ánh xạ qua [`componentSyllables.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/componentSyllables.ts) (gồm chuẩn hóa dấu cũ/mới trong [`vietnameseToneNormalize.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/vietnameseToneNormalize.ts)).
   - 13 khóa chưa có mẫu trong [`pendingKeys.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/pendingKeys.ts) được đánh dấu im lặng sạch (không phát tiếng beep tổng hợp), giữ chỗ để bổ sung sau; tiếng ngoài kho vẫn hiển thị trong bài và được bỏ qua mượt khi phát.
4. **WSOLA 2.0 Runtime 8 mức tốc độ (`0.5x–1.2x`):**
   - Dùng bộ kéo giãn thời lượng bảo toàn cao độ thuần TypeScript trong [`AudioDspProcessor.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/AudioDspProcessor.ts) kết hợp với [`WebAudioEngine.ts`](file:///d:/Workspace/web_apps/app_hoc_danh_van/src/core/audio/WebAudioEngine.ts) (duy nhất 1 `AudioContext`), thay cho bước kéo giãn tĩnh bằng FFmpeg ở build-time.
5. **Loại bỏ di sản Sprite & Zalo TTS:**
   - Gỡ bỏ `SpriteManager`, `AudioSpritePlayer`, `ZaloTtsClient`, `LessonAudioSyncer`, `public/audio/sprite-main.*`, `public/audio/audio-map.json` và các script tạo TTS/đóng gói sprite cũ. Giữ nguyên quyết định cấm dùng Web Speech API (`window.speechSynthesis`).

## Các Phương Án Đã Cân Nhắc & Lý Do Bác Bỏ (Alternatives Considered)

### 1. Giữ Master Audio Sprite + Zalo TTS dự phòng như ADR-001
* **Nhược điểm:** Không chạy 100% offline cho từ mới tự nhập, duy trì hai pipeline giải mã và lưu trữ song song phức tạp, phụ thuộc API bên thứ ba.
* **Kết luận:** **Bác bỏ** (đã thay thế bởi kho 28 gói thống nhất).

### 2. Gộp toàn bộ 12.086 tiếng vào 1 tệp nhị phân ~73 MiB duy nhất
* **Nhược điểm:** Khi mạng chập chờn ở lần tải đầu, lỗi giữa chừng có thể buộc tải lại toàn bộ ~73 MiB thay vì resume ở mức gói nhỏ.
* **Kết luận:** **Tạm chưa chọn** — giữ 28 gói theo chữ cái đầu là đường cơ sở ổn định đã kiểm chứng SHA-256; chỉ cân nhắc đổi số gói nếu phép đo trên thiết bị thi thực tế chứng minh có lợi ích rõ rệt.

## Hệ Quả & Trách Nhiệm Kỹ Thuật (Consequences)
- **Tích cực:**
  - 100% offline cho toàn bộ 12.086 âm tiết tiếng Việt sau lần chuẩn bị đầu; 0 chi phí và 0 phụ thuộc API TTS ngoài.
  - Một luồng phát duy nhất (`LessonPlayer` → `AudioLibrary`) cho cả `Bé Đọc`, `Bảng Chữ Cái`, `Bảng Vần` và `Khay Ghép Vần`.
- **Trách nhiệm kỹ thuật:**
  - 28 tệp `.bin` và `syllables-index.<hash>.json` được gitignore và phân phối qua GitHub Release / `AUDIO_PACKS_ARCHIVE_URL`; quy trình CI/Vercel chạy `node scripts/ensure-audio-packs.js` và `node scripts/verify-vietsyllables-packs.js` trước khi build.
  - Cần giữ đồng bộ `raw-audio/manifest.json`, `raw-audio/pending-rimes.json` và `src/core/audio/pendingKeys.ts` (đang được test coverage kiểm tra).
  - Backlog theo dõi sau: bổ sung 13 khóa chờ mẫu và đánh giá lại 10 mẫu âm ngắn nhạy cảm (`óc`, `ích`...) qua thẩm âm trên thiết bị thực tế.
