# Offline Audio Preload Gate (`vietsyllables.com` — 12.086 Âm Tiết)

> Đặc tả lịch sử của bản chuyển sang VietSyllables. Xem [cách cài và cập nhật kho âm hiện tại](../../README.md#luồng-kỹ-thuật).

## Problem Statement
*Làm thế nào để đảm bảo mọi phụ huynh và giáo viên mở web/PWA lần đầu trên điện thoại hoặc iPad đều có sẵn 100% kho 12.086 âm tiết giọng chuẩn `vb_northern_hn_female_nh` offline ngay khi vào màn hình học, giữ nguyên chất lượng MP3 gốc (76.59 MB / 73.05 MiB), tải ổn định trên 4G và khởi động lại được ngay cả khi mất mạng hoàn toàn?*

## Recommended Direction
Đóng gói toàn bộ 12.086 file `.mp3` gốc (**76.593.953 bytes** = 73.05 MiB, **không nén lại**) thành **~28 gói nhị phân đặt tên ASCII** (`public/audio/packs/v1/pack_<ascii>.<hash>.bin` + `syllables-index.<hash>.json`) kèm file manifest sinh lúc build (`generatedPackManifest.ts`).

1. **App Shell PWA (`Service Worker`):** Precache HTML/JS/CSS, `sprite-main.mp3/.webm`, `audio-map.json` (đồng bộ exact URL `?v=`) và `syllables-index.<hash>.json` để tắt mạng và reload lạnh vẫn mở được app.
2. **Preload Gate (`AudioPreloadOverlay`):** Chỉ mở khóa khi **cả** Service Worker sẵn sàng **và** 100% 28 packs qua kiểm tra `Content-Type` (chống HTML rewrite) + `SHA-256` đã commit vào IndexedDB (`DB_VERSION = 2`, chờ `tx.oncomplete`, dọn pack version cũ trước để không cần gấp đôi dung lượng trống). Tiến trình tính theo byte thực tế (`XX.X / 73.05 MiB`).
3. **Runtime Tiết Kiệm RAM & Storage:** Giữ nguyên MP3 compressed bytes trong `audio_packs` (tuyệt đối không lưu ngược WAV vào `audio_clips`), decode on-demand vào `dynamicBuffers` có giới hạn **LRU (~100 clips)**, chuẩn hóa dấu cũ $\leftrightarrow$ mới (`hòa` $\leftrightarrow$ `hoà`), phân biệt vần tắc trong DSP, và im lặng sạch (không gọi Zalo / không kêu beep) với bước 3 vần khép tắc ngoài sprite.

## Key Assumptions & Trade-offs Validated via 2-Cycle Adversarial Review
- [x] **Offline thật sự cần cả Service Worker + IndexedDB:** Nếu thiếu SW precache App Shell & Sprite, reload offline sẽ lỗi ngay dù 73 MiB packs đã nằm trong IndexedDB.
- [x] **Tương thích Vercel, GitHub Pages & iOS Safari:** Tên file ASCII, `BASE_URL`, hash trong URL chống `immutable` cache, `tx.oncomplete` + `onblocked`/`onversionchange`, và nút kích hoạt `AudioContext` cho iOS.
- [x] **Phân phối packs khi `.gitignore`:** Lưu 28 packs + index trên GitHub Release (hoặc R2) để workflow CI GitHub Pages / Vercel tải vào `public/audio/packs/` lúc build deploy.
- [x] **Ưu tiên chất lượng gốc (Cách 1):** Master Sprite chỉ giữ âm đầu + vần + dấu thanh để đánh vần từng bước; mọi tiếng hoàn chỉnh (kể cả từ SGK) đều phát MP3 gốc 44.1kHz từ 28 packs.
- [ ] **Trade-off iOS Safari 7-day ITP eviction:** Web mở trên Safari thường (chưa Thêm vào MH chính) có thể bị iOS xóa dữ liệu sau 7 ngày không dùng; bổ sung hướng dẫn cài PWA trên màn hình preload.

## MVP Scope
- **Trong phạm vi (In):** 28 ASCII hashed packs, `generatedPackManifest.ts`, `DB_VERSION = 2` + `tx.oncomplete` + purge old packs, Service Worker PWA App Shell, `AudioPreloadOverlay` (resume, SHA-256 verify, quota/blocked error handling), decode on-demand + LRU cap + chuẩn hóa dấu cũ/mới.
- **Ngoài phạm vi (Not Doing):** Không re-encode MP3 gốc; không lưu 12.086 file rời trong `public/`; không lưu WAV 12.086 file vào IndexedDB; không hỗ trợ nhiều giọng vùng miền song song ở v1; chưa tự host Tesseract OCR `.traineddata` (vẫn yêu cầu mạng riêng cho lần OCR mới nếu chưa cache).
