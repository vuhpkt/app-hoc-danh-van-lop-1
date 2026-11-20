# Học đánh vần Tiếng Việt lớp 1

Ứng dụng web hỗ trợ trẻ luyện đọc trơn, đánh vần và học 29 chữ cái, 11 âm ghép, `Bảng Vần` cùng `Khay Ghép Vần` trong màn hình `Bảng Chữ Cái`. Người dùng có thể chọn một trong bốn bài mẫu hoặc nhập bài mới. Sau khi chuẩn bị kho âm lần đầu, hai màn hình học có thể mở và phát khi mất mạng.

## Chạy dự án

Dùng Node.js 22.18 trở lên. Kho âm tiết VietSyllables được phân phối riêng. Tải và xác minh từ biến môi trường `AUDIO_PACKS_ARCHIVE_URL`, hoặc tạo các gói từ kho nguồn nếu có bản sao dữ liệu.

```sh
npm ci
node scripts/ensure-audio-packs.js
npm run dev
```

`npm test` chạy kiểm thử. `npm run build` tạo thư mục `dist`. Dùng `npm run preview` để kiểm tra service worker và chức năng ngoại tuyến trên bản build.

Nếu có bộ MP3 nguồn trong `vietsyllables-audio/vb_northern_hn_female_nh`, chạy `node scripts/pack-vietsyllables-bundle.js`. Quy trình GitHub Pages và Vercel dùng archive VietSyllables đã xác minh.

## Luồng kỹ thuật

1. [Giao diện Bé Đọc](src/pages/KidLearningPage.tsx) nhận văn bản, lưu bài hiện tại trong localStorage và chuyển nội dung cho [bộ phân tích ngữ âm](src/core/parser/vietnamesePhonics.ts). Bài đã lưu từ bản trước vẫn mở được.
2. [Bộ phát](src/core/audio/LessonPlayer.ts) lấy các bước của công thức. Với tiếng **trường**, các mẫu đọc lần lượt là **trờ**, **ương**, **trương**, **huyền**, **trường**. Khóa âm đầu, vần và thanh được [ánh xạ đến tên mẫu có sẵn](src/core/audio/componentSyllables.ts).
3. [Kho âm](src/core/audio/AudioLibrary.ts) dùng một chỉ mục để biết gói nào chứa đoạn MP3, đoạn bắt đầu ở byte nào và dài bao nhiêu. Cả đọc trơn, đánh vần và bảng chữ cái dùng MP3 gốc từ cùng 28 gói chứa 12.086 tiếng. Bảng ánh xạ có 177 khóa và còn 13 khóa chưa có mẫu.
4. Bộ phát giải mã từng đoạn khi cần, giữ bộ đệm hữu hạn và dùng WSOLA để đổi thời lượng mà vẫn giữ cao độ. Giao diện tô sáng theo bước. Tiếng ngoài kho vẫn hiện trong bài và được bỏ qua khi phát.
5. [Service worker](src/sw.ts) chuẩn bị giao diện và chỉ mục ngoại tuyến. Khi cập nhật từ bản có sẵn kho VietSyllables, trình duyệt dùng lại các gói âm tiết đã xác minh.

Bản hiện tại nhận bài qua văn bản. Luồng lấy văn bản từ ảnh sẽ được tích hợp khi có API nguồn.
